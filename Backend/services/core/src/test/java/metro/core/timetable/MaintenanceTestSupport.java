package metro.core.timetable;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import javax.sql.DataSource;
import metro.core.PooledDatabase;
import metro.core.events.OutboxRepository;
import metro.core.orderedstops.DirectionalNetworkRepository;
import metro.core.orderedstops.JdbcDirectionalNetworkRepository;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import tools.jackson.databind.json.JsonMapper;

/**
 * Staff maintenance on a migrated PostgreSQL database of its own, with its transactions. A test can hold an operation
 * after it read and before it writes, and make the outbox fail.
 */
final class MaintenanceTestSupport implements AutoCloseable {

    /** A Monday, always in the future of these tests. */
    static final LocalDate MONDAY = LocalDate.parse("2031-01-06");

    private static final AtomicInteger NETWORKS = new AtomicInteger();

    private final AnnotationConfigApplicationContext context;
    final DataSource dataSource;
    final JdbcClient jdbc;
    final TimetableMaintenanceService service;
    final FailingOutbox outbox;
    private final PausingRepository repository;

    MaintenanceTestSupport() {
        context = new AnnotationConfigApplicationContext(Config.class);
        dataSource = context.getBean(DataSource.class);
        jdbc = context.getBean(JdbcClient.class);
        service = context.getBean(TimetableMaintenanceService.class);
        outbox = context.getBean(FailingOutbox.class);
        repository = context.getBean(PausingRepository.class);
    }

    @Override
    public void close() {
        context.close();
    }

    /**
     * Runs {@code held} until it has read and is about to write, then {@code during}, and lets {@code held} write only
     * after {@code during} ended or waits for a lock. Failures of either are thrown.
     */
    void interleaved(Callable<?> held, Callable<?> during) throws Exception {
        CountDownLatch ready = new CountDownLatch(1);
        CountDownLatch go = new CountDownLatch(1);
        repository.pause.set(() -> {
            ready.countDown();
            try {
                if (!go.await(60, TimeUnit.SECONDS)) {
                    throw new IllegalStateException("never released");
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException(e);
            }
        });
        try (ExecutorService threads = Executors.newFixedThreadPool(2)) {
            Future<?> first = threads.submit(held);
            try {
                assertThat(ready.await(30, TimeUnit.SECONDS)).as("the held operation got to its writes").isTrue();
                Future<?> second = threads.submit(during);
                awaitDoneOrBlocked(second);
                go.countDown();
                first.get(30, TimeUnit.SECONDS);
                second.get(30, TimeUnit.SECONDS);
            } finally {
                go.countDown();
            }
        }
    }

    private void awaitDoneOrBlocked(Future<?> call) throws SQLException {
        Instant limit = Instant.now().plusSeconds(20);
        try (var connection = dataSource.getConnection(); var statement = connection.createStatement()) {
            while (Instant.now().isBefore(limit)) {
                if (call.isDone()) {
                    return;
                }
                try (var rows = statement.executeQuery("SELECT COUNT(*) FROM pg_stat_activity "
                        + "WHERE datname = current_database() AND wait_event_type = 'Lock'")) {
                    rows.next();
                    if (rows.getInt(1) > 0) {
                        return;
                    }
                }
            }
        }
        throw new AssertionError("this call neither ended nor waited for a lock");
    }

    /**
     * Two new lines, each with one direction over the same stops 1 to 4, and an extra stop in neither. Each direction
     * has a version in force with two trips, at 08:00 and 09:00, ten minutes between stops.
     */
    Network network() {
        Network network = new Network("net" + NETWORKS.incrementAndGet());
        for (String stop : List.of("1", "2", "3", "4", "extra")) {
            jdbc.sql("INSERT INTO network_stop (id, name) VALUES (?, ?)").params(network.stop(stop), stop).update();
        }
        for (String line : List.of(network.lineA(), network.lineB())) {
            jdbc.sql("INSERT INTO network_line (id, designation) VALUES (?, ?)").params(line, line).update();
            jdbc.sql("INSERT INTO network_direction (line_id, direction_id, origin_label, destination_label) "
                    + "VALUES (?, 'out', 'a', 'b')").params(line).update();
            for (int position = 1; position <= 4; position++) {
                jdbc.sql("INSERT INTO stop_on_direction (line_id, direction_id, position, stop_id) "
                        + "VALUES (?, 'out', ?, ?)").params(line, position, network.stop("" + position)).update();
            }
            jdbc.sql("INSERT INTO timetable_version (timetable_version_id, line_id, direction_id, service_day_type, "
                    + "effective_from) VALUES (?, ?, 'out', 'WEEKDAY', DATE '2026-01-05')")
                    .params(line + "-now", line).update();
            for (int trip = 1; trip <= 2; trip++) {
                String tripId = line + "-now-" + trip;
                jdbc.sql("INSERT INTO scheduled_trip (trip_id, timetable_version_id, line_id, direction_id, sequence) "
                        + "VALUES (?, ?, ?, 'out', ?)").params(tripId, line + "-now", line, trip).update();
                for (int position = 1; position <= 4; position++) {
                    jdbc.sql("INSERT INTO scheduled_stop_time (trip_id, line_id, direction_id, position, stop_id, "
                            + "local_time, day_offset) VALUES (?, ?, 'out', ?, ?, ?, 0)")
                            .params(tripId, line, position, network.stop("" + position),
                                    LocalTime.of(7 + trip, (position - 1) * 10)).update();
                }
            }
        }
        return network;
    }

    /** A timetable with one trip at 07:00 that calls at these stops. */
    static TimetableUpdateRequest timetable(Network network, LocalDate from, String... stops) {
        List<TimetableUpdateRequest.StopTime> times = new ArrayList<>();
        for (String stop : stops) {
            times.add(new TimetableUpdateRequest.StopTime(network.stop(stop), LocalTime.of(7, times.size() * 10), 0));
        }
        return new TimetableUpdateRequest(from, null, List.of(new TimetableUpdateRequest.Trip(times)));
    }

    static StopSequenceUpdateRequest sequence(Network network, String... stops) {
        return new StopSequenceUpdateRequest(List.of(stops).stream()
                .map(stop -> new StopSequenceUpdateRequest.Entry(network.stop(stop), null)).toList());
    }

    /** The same stops, with the time of stop 2 of one trip moved. */
    static StopSequenceUpdateRequest typed(Network network, String tripId, String time) {
        return new StopSequenceUpdateRequest(sequence(network, "1", "2", "3", "4").stops(),
                List.of(new StopSequenceUpdateRequest.TypedStopTime(tripId, network.stop("2"), LocalTime.parse(time),
                        0)));
    }

    /** "position:stop@time" of a trip, in order. */
    List<String> times(String tripId) {
        return jdbc.sql("SELECT position, stop_id, to_char(local_time, 'HH24:MI') AS t FROM scheduled_stop_time "
                        + "WHERE trip_id = ? ORDER BY position").params(tripId)
                .query((row, n) -> row.getInt("position") + ":" + Network.label(row.getString("stop_id")) + "@"
                        + row.getString("t")).list();
    }

    List<String> stops(String line) {
        return jdbc.sql("SELECT stop_id FROM stop_on_direction WHERE line_id = ? ORDER BY position").params(line)
                .query((row, n) -> Network.label(row.getString("stop_id"))).list();
    }

    /** Names of one test's lines and stops. */
    record Network(String prefix) {

        String lineA() {
            return prefix + "a";
        }

        String lineB() {
            return prefix + "b";
        }

        String stop(String label) {
            return prefix + "-stop-" + label;
        }

        static String label(String stopId) {
            return stopId.substring(stopId.lastIndexOf('-') + 1);
        }
    }

    /** The first operation that gets to its writes runs {@link #pause}. */
    static class PausingRepository extends JdbcTimetableMaintenanceRepository {

        final AtomicReference<Runnable> pause = new AtomicReference<>();

        PausingRepository(JdbcClient jdbc, JdbcTemplate jdbcTemplate) {
            super(jdbc, jdbcTemplate);
        }

        private void pauseOnce() {
            Runnable action = pause.getAndSet(null);
            if (action != null) {
                action.run();
            }
        }

        @Override
        public void insertVersion(String versionId, String lineId, String directionId, ServiceDayType serviceDayType,
                TimetableUpdateRequest.Source source, LocalDate effectiveFrom) {
            pauseOnce();
            super.insertVersion(versionId, lineId, directionId, serviceDayType, source, effectiveFrom);
        }

        @Override
        public void replaceStopSequence(String lineId, String directionId, List<String> stopIds,
                List<PositionedStopTime> remappedStopTimes) {
            pauseOnce();
            super.replaceStopSequence(lineId, directionId, stopIds, remappedStopTimes);
        }
    }

    /** An outbox that can refuse an event. */
    static class FailingOutbox extends OutboxRepository {

        volatile boolean failing;

        FailingOutbox(JdbcClient jdbc) {
            super(jdbc);
        }

        @Override
        public void add(UUID eventId, String routingKey, String payload, Instant createdAt) {
            if (failing) {
                throw new IllegalStateException("outbox failed");
            }
            super.add(eventId, routingKey, payload, createdAt);
        }
    }

    @EnableTransactionManagement
    @Import(TimetableMaintenanceService.class)
    static class Config {

        @Bean
        DataSource dataSource() {
            return PooledDatabase.migrated();
        }

        @Bean
        PlatformTransactionManager transactionManager(DataSource dataSource) {
            return new DataSourceTransactionManager(dataSource);
        }

        @Bean
        JdbcClient jdbcClient(DataSource dataSource) {
            return JdbcClient.create(dataSource);
        }

        @Bean
        JdbcTemplate jdbcTemplate(DataSource dataSource) {
            return new JdbcTemplate(dataSource);
        }

        @Bean
        DirectionalNetworkRepository network(JdbcClient jdbc) {
            return new JdbcDirectionalNetworkRepository(jdbc);
        }

        @Bean
        PausingRepository maintenanceRepository(JdbcClient jdbc, JdbcTemplate jdbcTemplate) {
            return new PausingRepository(jdbc, jdbcTemplate);
        }

        @Bean
        FailingOutbox outbox(JdbcClient jdbc) {
            return new FailingOutbox(jdbc);
        }

        @Bean
        JsonMapper json() {
            return JsonMapper.builder().build();
        }

        @Bean
        Clock clock() {
            return Clock.systemUTC();
        }
    }
}
