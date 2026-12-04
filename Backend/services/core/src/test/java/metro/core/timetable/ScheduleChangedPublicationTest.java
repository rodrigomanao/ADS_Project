package metro.core.timetable;

import static metro.core.timetable.MaintenanceTestSupport.MONDAY;
import static metro.core.timetable.MaintenanceTestSupport.sequence;
import static metro.core.timetable.MaintenanceTestSupport.timetable;
import static metro.core.timetable.MaintenanceTestSupport.typed;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import metro.core.RabbitTestSupport;
import metro.core.events.OutboxPublisher;
import metro.core.security.ApiException;
import metro.core.security.ErrorCode;
import metro.core.timetable.MaintenanceTestSupport.Network;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.rabbit.connection.CachingConnectionFactory;
import org.springframework.amqp.rabbit.core.RabbitAdmin;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * 009 T042 (003 T023; contracts/schedule-changed.md): each version that staff save is announced, once and nothing
 * else. The tests of what is not announced end with a save that is, so that they cannot pass by announcing nothing.
 */
class ScheduleChangedPublicationTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private static MaintenanceTestSupport support;
    private static TransactionTemplate transactions;
    private static CachingConnectionFactory connections;
    private static RabbitTemplate rabbit;
    private static RabbitAdmin admin;
    private static OutboxPublisher publisher;

    private Network net;
    private String queue;

    @BeforeAll
    static void start() {
        support = new MaintenanceTestSupport();
        transactions = new TransactionTemplate(new DataSourceTransactionManager(support.dataSource));
        connections = RabbitTestSupport.connections();
        rabbit = new RabbitTemplate(connections);
        admin = new RabbitAdmin(connections);
        admin.declareExchange(new TopicExchange("metro.events", true, false));
        publisher = new OutboxPublisher(support.outbox, rabbit, JSON, Clock.systemUTC());
        // The timetables of the seed are not announced.
        assertThat(support.jdbc.sql("SELECT COUNT(*) FROM outbox_event").query(Integer.class).single()).isZero();
    }

    @AfterAll
    static void stop() {
        connections.destroy();
        support.close();
    }

    @BeforeEach
    void clean() {
        support.outbox.failing = false;
        support.jdbc.sql("TRUNCATE outbox_event").update();
        net = support.network();
        Queue declared = new Queue("test." + UUID.randomUUID(), true, false, false);
        queue = declared.getName();
        admin.declareQueue(declared);
        admin.declareBinding(BindingBuilder.bind(declared).to(new TopicExchange("metro.events"))
                .with("schedule.changed.v1"));
    }

    @AfterEach
    void deleteQueue() {
        admin.deleteQueue(queue);
    }

    @Test
    void savedVersionArrivesInTheEnvelope() {
        Instant before = Instant.now().truncatedTo(ChronoUnit.MICROS);
        TimetableVersionResponse saved = save(MONDAY);
        Instant after = Instant.now();
        publisher.publishPending();
        publisher.publishPending();

        List<Message> messages = messages();
        assertThat(messages).hasSize(1);
        assertThat(messages.getFirst().getMessageProperties().getType()).isEqualTo("ScheduleChanged");
        JsonNode event = JSON.readTree(messages.getFirst().getBody());
        assertThat(event.propertyNames()).containsExactlyInAnyOrder("eventId", "eventType", "version", "occurredAt",
                "producer", "data");
        assertThat(UUID.fromString(event.get("eventId").asString())).hasToString(event.get("eventId").asString());
        assertThat(messages.getFirst().getMessageProperties().getMessageId())
                .isEqualTo(event.get("eventId").asString());
        assertThat(event.get("eventType").asString()).isEqualTo("ScheduleChanged");
        assertThat(event.get("version").isInt()).isTrue();
        assertThat(event.get("version").asInt()).isEqualTo(1);
        assertThat(event.get("producer").asString()).isEqualTo("core");
        JsonNode data = event.get("data");
        assertThat(data.propertyNames()).containsExactlyInAnyOrder("timetableVersionId", "lineId", "directionId",
                "serviceDayType", "effectiveFrom", "createdAt");
        assertThat(data.get("timetableVersionId").asString()).isEqualTo(saved.timetableVersionId());
        assertThat(data.get("lineId").asString()).isEqualTo(net.lineA());
        assertThat(data.get("directionId").asString()).isEqualTo("out");
        assertThat(data.get("serviceDayType").asString()).isEqualTo("WEEKDAY");
        assertThat(data.get("effectiveFrom").asString()).isEqualTo("2031-01-06");
        assertThat(data.get("createdAt").asString()).endsWith("Z").isEqualTo(event.get("occurredAt").asString());
        assertThat(Instant.parse(data.get("createdAt").asString())).isBetween(before, after);
    }

    @Test
    void eachKindOfDayIsAnnouncedAndAVersionWithoutTripsToo() {
        List<String> saved = new ArrayList<>();
        for (String day : List.of("WEEKDAY", "SATURDAY", "SUNDAY_OR_HOLIDAY")) {
            saved.add(support.service.replaceTimetable(net.lineA(), "out", day,
                    new TimetableUpdateRequest(MONDAY, null, List.of())).timetableVersionId());
        }
        saved.add(save(MONDAY.plusWeeks(1)).timetableVersionId());
        publisher.publishPending();

        assertThat(versions(received())).containsExactlyElementsOf(saved);
    }

    @Test
    void refusedSavesAnnounceNothing() {
        String line = net.lineA();
        refused(ErrorCode.EFFECTIVE_DATE_NOT_FUTURE, line, "out", "WEEKDAY", timetable(net, LocalDate.of(2026, 1, 1),
                "1", "2"));
        refused(ErrorCode.INVALID_TIMETABLE, line, "out", "WEEKDAY", timetable(net, MONDAY, "2", "1"));
        refused(ErrorCode.INVALID_TIMETABLE, line, "out", "WEEKDAY", timetable(net, MONDAY, "1", "extra"));
        refused(ErrorCode.LINE_NOT_FOUND, "nowhere", "out", "WEEKDAY", timetable(net, MONDAY, "1", "2"));
        refused(ErrorCode.DIRECTION_NOT_FOUND, line, "nowhere", "WEEKDAY", timetable(net, MONDAY, "1", "2"));
        assertThatThrownBy(() -> support.service.replaceTimetable(line, "out", "FRIDAY",
                timetable(net, MONDAY, "1", "2"))).isNotNull();

        String saved = save(MONDAY).timetableVersionId();
        refused(ErrorCode.TIMETABLE_VERSION_EXISTS, line, "out", "WEEKDAY", timetable(net, MONDAY, "1", "2"));
        publisher.publishPending();
        assertThat(versions(received())).containsExactly(saved);
    }

    /** A trip already has the identifier of the new one, so the version is written and its trip is not. */
    @Test
    void saveThatFailsHalfWayAnnouncesNothing() {
        String blocked = "staff-" + net.lineA() + "-out-weekday-" + MONDAY + "-trip-1";
        support.jdbc.sql("INSERT INTO scheduled_trip (trip_id, timetable_version_id, line_id, direction_id, sequence) "
                + "VALUES (?, ?, ?, 'out', 9)").params(blocked, net.lineA() + "-now", net.lineA()).update();
        assertThatThrownBy(() -> save(MONDAY)).isNotNull();
        assertThat(versionCount()).isEqualTo(1);

        String saved = save(MONDAY.plusWeeks(1)).timetableVersionId();
        publisher.publishPending();
        assertThat(versions(received())).containsExactly(saved);
    }

    @Test
    void failureOfTheOutboxUndoesTheVersion() {
        support.outbox.failing = true;
        assertThatThrownBy(() -> save(MONDAY)).hasMessageContaining("outbox failed");
        assertThat(versionCount()).isEqualTo(1);
        assertThat(support.times("staff-" + net.lineA() + "-out-weekday-" + MONDAY + "-trip-1")).isEmpty();

        support.outbox.failing = false;
        String saved = save(MONDAY).timetableVersionId();
        publisher.publishPending();
        assertThat(versions(received())).containsExactly(saved);
    }

    @RepeatedTest(5)
    void tenSavesOfOneVersionAtOnceAnnounceItOnce() throws Exception {
        CountDownLatch go = new CountDownLatch(1);
        int saved = 0;
        try (ExecutorService threads = Executors.newFixedThreadPool(10)) {
            List<Future<Boolean>> calls = new ArrayList<>();
            for (int i = 0; i < 10; i++) {
                calls.add(threads.submit(() -> {
                    go.await();
                    try {
                        save(MONDAY);
                        return true;
                    } catch (ApiException e) {
                        assertThat(e.code()).isEqualTo(ErrorCode.TIMETABLE_VERSION_EXISTS);
                        return false;
                    }
                }));
            }
            go.countDown();
            for (Future<Boolean> call : calls) {
                saved += call.get(60, TimeUnit.SECONDS) ? 1 : 0;
            }
        }
        publisher.publishPending();

        assertThat(saved).isEqualTo(1);
        assertThat(versions(received())).containsExactly("staff-" + net.lineA() + "-out-weekday-" + MONDAY);
    }

    /** Interleaved: the same version saved while the first save is open; and another version. */
    @Test
    void savesDuringAnOpenSaveAnnounceEachVersionOnce() throws Exception {
        support.interleaved(() -> save(MONDAY), () -> {
            assertThatExceptionOfType(ApiException.class).isThrownBy(() -> save(MONDAY));
            return save(MONDAY.plusWeeks(1));
        });
        publisher.publishPending();

        String version = "staff-" + net.lineA() + "-out-weekday-";
        assertThat(versions(received())).containsExactlyInAnyOrder(version + MONDAY,
                version + MONDAY.plusWeeks(1));
    }

    @Test
    void publisherRunningAtOnceWithSavesAndRollbacksAnnouncesExactlyTheSaved() throws Exception {
        AtomicBoolean done = new AtomicBoolean();
        List<String> saved = new ArrayList<>();
        try (ExecutorService threads = Executors.newFixedThreadPool(5)) {
            Future<?> publishing = threads.submit(() -> {
                while (!done.get()) {
                    publisher.publishPending();
                }
            });
            List<Future<List<String>>> writers = new ArrayList<>();
            for (int i = 0; i < 4; i++) {
                int writer = i;
                writers.add(threads.submit(() -> {
                    List<String> mine = new ArrayList<>();
                    for (int n = 0; n < 8; n++) {
                        LocalDate from = MONDAY.plusWeeks(writer * 8L + n);
                        if (n % 4 == 3) {
                            transactions.executeWithoutResult(status -> {
                                save(from);
                                status.setRollbackOnly();
                            });
                        } else {
                            mine.add(save(from).timetableVersionId());
                        }
                    }
                    return mine;
                }));
            }
            try {
                for (Future<List<String>> writer : writers) {
                    saved.addAll(writer.get(60, TimeUnit.SECONDS));
                }
            } finally {
                done.set(true);
            }
            publishing.get(30, TimeUnit.SECONDS);
        }
        publisher.publishPending();

        assertThat(saved).hasSize(24);
        assertThat(versions(received())).containsExactlyInAnyOrderElementsOf(saved);
    }

    @Test
    void brokerDownDoesNotFailTheSaveNorLoseTheEvent() {
        String saved;
        RabbitTestSupport.stopBroker();
        try {
            saved = save(MONDAY).timetableVersionId();
            publisher.publishPending();
            assertThat(versionCount()).isEqualTo(2);
        } finally {
            RabbitTestSupport.startBroker();
        }
        publisher.publishPending();
        publisher.publishPending();

        assertThat(versions(received())).containsExactly(saved);
    }

    @Test
    void changesOfStopsAndThePreviewAnnounceNothing() {
        support.service.previewStopSequence(net.lineA(), "out", sequence(net, "1", "2", "4"));
        support.service.replaceStopSequence(net.lineA(), "out", typed(net, net.lineA() + "-now-1", "08:12"));
        support.service.replaceStopSequence(net.lineA(), "out", sequence(net, "1", "2", "4"));

        String saved = save(MONDAY, "1", "2", "4").timetableVersionId();
        publisher.publishPending();
        assertThat(versions(received())).containsExactly(saved);
    }

    /** The source that staff write is free text, and stays out of the event. */
    @Test
    void theSourceAndTheTripsAreNotAnnounced() {
        TimetableUpdateRequest request = new TimetableUpdateRequest(MONDAY, new TimetableUpdateRequest.Source(
                "Written by Ana Staff", "https://example.test/ana", null, null),
                timetable(net, MONDAY, "1", "2").trips());
        support.service.replaceTimetable(net.lineA(), "out", "WEEKDAY", request);
        publisher.publishPending();

        List<JsonNode> events = received();
        assertThat(events).hasSize(1);
        assertThat(events.getFirst().toString()).doesNotContain("Ana", "example.test", "trip", net.stop("1"));
    }

    private void refused(ErrorCode code, String line, String direction, String day, TimetableUpdateRequest request) {
        assertThatExceptionOfType(ApiException.class)
                .isThrownBy(() -> support.service.replaceTimetable(line, direction, day, request))
                .satisfies(e -> assertThat(e.code()).isEqualTo(code));
    }

    private TimetableVersionResponse save(LocalDate from) {
        return save(from, "1", "2", "3", "4");
    }

    private TimetableVersionResponse save(LocalDate from, String... stops) {
        return support.service.replaceTimetable(net.lineA(), "out", "WEEKDAY", timetable(net, from, stops));
    }

    private int versionCount() {
        return support.jdbc.sql("SELECT COUNT(*) FROM timetable_version WHERE line_id = ?").params(net.lineA())
                .query(Integer.class).single();
    }

    private static List<String> versions(List<JsonNode> events) {
        return events.stream().map(event -> event.get("data").get("timetableVersionId").asString()).toList();
    }

    private List<JsonNode> received() {
        return messages().stream().map(message -> JSON.readTree(message.getBody())).toList();
    }

    private List<Message> messages() {
        List<Message> messages = new ArrayList<>();
        for (Message message = rabbit.receive(queue, 500); message != null; message = rabbit.receive(queue, 500)) {
            messages.add(message);
        }
        return messages;
    }
}
