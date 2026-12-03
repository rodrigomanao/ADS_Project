package metro.core.disruptions;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Future;
import javax.sql.DataSource;
import metro.core.PooledDatabase;
import metro.core.account.AccountRepository;
import metro.core.events.OutboxRepository;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

/** The disruption service on a migrated PostgreSQL database of its own, with a clock the test moves. */
final class DisruptionTestSupport {

    static final String TRIP = "mm-2026-11-28-s2-DU-1-647";
    /** Line 1, outbound, 23:50:00 to 00:54:32 of the next day. */
    static final String LATE_TRIP = "mm-2026-11-28-s2-DU-0-585";
    static final LocalDate DATE = LocalDate.parse("2026-12-03");

    private final DataSource dataSource;
    final JdbcClient jdbc;
    final TransactionTemplate transactions;
    final DisruptionService service;
    final MovableClock clock = new MovableClock(Instant.parse("2026-12-03T09:40:00Z"));
    final UUID staff;

    DisruptionTestSupport() {
        dataSource = PooledDatabase.migrated();
        var transactionManager = new DataSourceTransactionManager(dataSource);
        jdbc = JdbcClient.create(dataSource);
        transactions = new TransactionTemplate(transactionManager);
        service = new DisruptionService(new DisruptionRepository(jdbc), new ServiceDayTrips(jdbc),
                new AccountRepository(jdbc), new OutboxRepository(jdbc), transactionManager,
                JsonMapper.builder().build(), clock);
        staff = account("Ana Staff");
    }

    UUID account(String name) {
        UUID id = UUID.randomUUID();
        jdbc.sql("INSERT INTO account (id, email, name, password_hash, profile, created_at) "
                        + "VALUES (:id, :email, :name, 'hash', 'STAFF', :at)")
                .param("id", id).param("email", id + "@example.test").param("name", name)
                .param("at", OffsetDateTime.ofInstant(clock.instant(), ZoneOffset.UTC)).update();
        return id;
    }

    /**
     * Until PostgreSQL says that a connection of this database waits for a lock. On a connection of its own:
     * inside a transaction PostgreSQL keeps answering the activity it saw first.
     */
    void awaitBlocked(Future<?> call) {
        Instant limit = Instant.now().plusSeconds(20);
        try (var connection = dataSource.getConnection(); var statement = connection.createStatement()) {
            while (Instant.now().isBefore(limit)) {
                assertThat(call.isDone()).as("this call must wait for the open transaction").isFalse();
                try (var rows = statement.executeQuery("SELECT COUNT(*) FROM pg_stat_activity "
                        + "WHERE datname = current_database() AND wait_event_type = 'Lock'")) {
                    rows.next();
                    if (rows.getInt(1) > 0) {
                        return;
                    }
                }
            }
        } catch (SQLException e) {
            throw new IllegalStateException(e);
        }
        throw new AssertionError("this call never waited");
    }

    int count(String table) {
        return jdbc.sql("SELECT COUNT(*) FROM " + table).query(Integer.class).single();
    }

    static Draft lineDelay() {
        return new Draft(DisruptionType.DELAY, DisruptionScope.LINE).line("line-1").period("10:00", "12:00").delay(10);
    }

    static Draft lineDiversion() {
        return new Draft(DisruptionType.DIVERSION, DisruptionScope.LINE).line("line-1").period("10:00", "12:00")
                .notice("Road works.").stops("stop-mercado", "stop-camara");
    }

    static Draft tripCancellation() {
        return new Draft(DisruptionType.CANCELLATION, DisruptionScope.TRIP).trip(LATE_TRIP, DATE);
    }

    static Draft stop() {
        return new Draft(DisruptionType.STOP, DisruptionScope.STOP).stop("stop-mercado").period("10:00", "12:00");
    }

    /** A request under construction; every change gives a copy. */
    record Draft(UUID requestId, DisruptionType type, DisruptionScope scope, String lineId, String tripId,
            LocalDate serviceDate, String stopId, LocalDateTime start, LocalDateTime end, Integer delay,
            List<String> stopIds, String notice) {

        Draft(DisruptionType type, DisruptionScope scope) {
            this(UUID.randomUUID(), type, scope, null, null, null, null, null, null, null, null, null);
        }

        NewDisruption build() {
            return new NewDisruption(requestId, type, scope, lineId, tripId, serviceDate, stopId, start, end, delay,
                    stopIds, notice);
        }

        Draft key(UUID key) {
            return new Draft(key, type, scope, lineId, tripId, serviceDate, stopId, start, end, delay, stopIds, notice);
        }

        Draft type(DisruptionType value) {
            return new Draft(requestId, value, scope, lineId, tripId, serviceDate, stopId, start, end, delay, stopIds,
                    notice);
        }

        Draft scope(DisruptionScope value) {
            return new Draft(requestId, type, value, lineId, tripId, serviceDate, stopId, start, end, delay, stopIds,
                    notice);
        }

        Draft line(String value) {
            return new Draft(requestId, type, scope, value, tripId, serviceDate, stopId, start, end, delay, stopIds,
                    notice);
        }

        Draft trip(String trip, LocalDate date) {
            return new Draft(requestId, type, scope, lineId, trip, date, stopId, start, end, delay, stopIds, notice);
        }

        Draft stop(String value) {
            return new Draft(requestId, type, scope, lineId, tripId, serviceDate, value, start, end, delay, stopIds,
                    notice);
        }

        /** Times of 2026-12-03, or full local times; null for none. */
        Draft period(String from, String to) {
            return new Draft(requestId, type, scope, lineId, tripId, serviceDate, stopId, local(from), local(to),
                    delay, stopIds, notice);
        }

        Draft delay(Integer value) {
            return new Draft(requestId, type, scope, lineId, tripId, serviceDate, stopId, start, end, value, stopIds,
                    notice);
        }

        Draft stops(String... values) {
            return new Draft(requestId, type, scope, lineId, tripId, serviceDate, stopId, start, end, delay,
                    values == null ? null : java.util.Arrays.asList(values), notice);
        }

        Draft notice(String value) {
            return new Draft(requestId, type, scope, lineId, tripId, serviceDate, stopId, start, end, delay, stopIds,
                    value);
        }

        private static LocalDateTime local(String value) {
            if (value == null) {
                return null;
            }
            return LocalDateTime.parse(value.length() == 5 ? DATE + "T" + value : value);
        }
    }

    /** A clock that only moves when told to. */
    static final class MovableClock extends Clock {

        private volatile Instant now;

        MovableClock(Instant now) {
            this.now = now;
        }

        void set(String instant) {
            now = Instant.parse(instant);
        }

        @Override
        public Instant instant() {
            return now;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }
    }
}
