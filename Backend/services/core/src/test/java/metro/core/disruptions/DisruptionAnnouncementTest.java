package metro.core.disruptions;

import static metro.core.disruptions.DisruptionTestSupport.lineDelay;
import static metro.core.disruptions.DisruptionTestSupport.lineDiversion;
import static metro.core.disruptions.DisruptionTestSupport.stop;
import static metro.core.disruptions.DisruptionTestSupport.tripCancellation;
import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.Collectors;
import metro.core.RabbitTestSupport;
import metro.core.disruptions.DisruptionTestSupport.Draft;
import metro.core.events.OutboxPublisher;
import metro.core.events.OutboxRepository;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.rabbit.connection.CachingConnectionFactory;
import org.springframework.amqp.rabbit.core.RabbitAdmin;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** 004 T029: what is recorded is announced, exactly that (FR-018; FR-019; SC-004). */
class DisruptionAnnouncementTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private static DisruptionTestSupport support;
    private static CachingConnectionFactory connections;
    private static RabbitTemplate rabbit;
    private static RabbitAdmin admin;
    private static OutboxPublisher publisher;

    private String queue;

    @BeforeAll
    static void start() {
        support = new DisruptionTestSupport();
        connections = RabbitTestSupport.connections();
        rabbit = new RabbitTemplate(connections);
        admin = new RabbitAdmin(connections);
        admin.declareExchange(new TopicExchange("metro.events", true, false));
        publisher = new OutboxPublisher(new OutboxRepository(support.jdbc), rabbit, JSON, support.clock);
    }

    @AfterAll
    static void stopConnections() {
        connections.destroy();
    }

    @BeforeEach
    void clean() {
        support.jdbc.sql("TRUNCATE disruption, disruption_stop, disruption_request, outbox_event").update();
        Queue declared = new Queue("test." + UUID.randomUUID(), true, false, false);
        queue = declared.getName();
        admin.declareQueue(declared);
        admin.declareBinding(BindingBuilder.bind(declared).to(new TopicExchange("metro.events"))
                .with("disruption.created.v1"));
    }

    /** A queue left bound could refuse or keep the messages of the next test. */
    @AfterEach
    void deleteQueue() {
        admin.deleteQueue(queue);
    }

    @Test
    void eachRecordedDisruptionArrivesInTheEnvelope() {
        List<Disruption> recorded = List.of(create(lineDelay()), create(tripCancellation()), create(lineDiversion()),
                create(stop()));

        publisher.publishPending();

        List<JsonNode> events = received();
        assertThat(disruptionIds(events)).containsExactlyInAnyOrderElementsOf(ids(recorded));
        for (JsonNode event : events) {
            assertThat(event.propertyNames()).containsExactlyInAnyOrder("eventId", "eventType", "version",
                    "occurredAt", "producer", "data");
            assertThat(event.get("eventType").asString()).isEqualTo("DisruptionCreated");
            assertThat(event.get("version").asInt()).isEqualTo(1);
            assertThat(event.get("producer").asString()).isEqualTo("core");
            assertThat(event.get("occurredAt").asString()).isEqualTo(support.clock.instant().toString());
            assertThat(event.toString()).doesNotContain(support.staff.toString(), "Ana Staff");
        }
    }

    @Test
    void repetitionAndClosureAnnounceNothingNew() {
        Draft draft = lineDelay();
        Disruption recorded = create(draft);
        create(draft);
        support.service.close(support.staff, recorded.id());
        publisher.publishPending();
        create(draft);
        publisher.publishPending();

        assertThat(disruptionIds(received())).containsExactly(recorded.id().toString());
    }

    @Test
    void brokerStoppedDoesNotFailTheRecordingNorLoseTheEvent() {
        Disruption recorded;
        RabbitTestSupport.stopBroker();
        try {
            publisher.publishPending();
            recorded = create(lineDelay());
            publisher.publishPending();
            assertThat(support.service.list()).containsExactly(recorded);
            support.service.close(support.staff, recorded.id());
        } finally {
            RabbitTestSupport.startBroker();
        }
        publisher.publishPending();
        publisher.publishPending();

        assertThat(disruptionIds(received())).containsExactly(recorded.id().toString());
    }

    /**
     * Interleaved: an earlier creation is still open when a later one is recorded and published. The earlier one
     * has the older time, and is not skipped when it commits.
     */
    @Test
    void creationThatCommitsAfterALaterOneIsNotSkipped() throws Exception {
        try (ExecutorService other = Executors.newSingleThreadExecutor()) {
            support.clock.set("2026-12-03T09:40:00Z");
            List<String> during = new ArrayList<>();
            Disruption earlier = support.transactions.execute(status -> {
                Disruption open = create(lineDelay());
                support.clock.set("2026-12-03T09:40:05Z");
                try {
                    Disruption later = other.submit(() -> {
                        Disruption recorded = create(stop());
                        publisher.publishPending();
                        return recorded;
                    }).get(30, TimeUnit.SECONDS);
                    during.addAll(disruptionIds(received()));
                    assertThat(during).containsExactly(later.id().toString());
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
                return open;
            });
            publisher.publishPending();

            assertThat(disruptionIds(received())).containsExactly(earlier.id().toString());
        } finally {
            support.clock.set("2026-12-03T09:40:00Z");
        }
    }

    @Test
    void publisherRunningAtOnceWithCreationsClosuresAndARollbackAnnouncesExactlyTheRecorded() throws Exception {
        AtomicBoolean done = new AtomicBoolean();
        CountDownLatch go = new CountDownLatch(1);
        try (ExecutorService threads = Executors.newFixedThreadPool(6)) {
            Future<?> publishing = threads.submit(() -> {
                while (!done.get()) {
                    publisher.publishPending();
                }
            });
            List<Future<?>> writers = new ArrayList<>();
            for (int i = 0; i < 4; i++) {
                int writer = i;
                writers.add(threads.submit(() -> {
                    go.await();
                    for (int n = 0; n < 10; n++) {
                        Draft draft = n % 2 == 0 ? lineDelay() : lineDiversion();
                        if (writer == 0 || n % 5 == 4) {
                            rolledBack(draft);
                        } else {
                            Disruption recorded = create(draft);
                            create(draft);
                            if (n % 3 == 0) {
                                support.service.close(support.staff, recorded.id());
                            }
                        }
                    }
                    return null;
                }));
            }
            go.countDown();
            try {
                for (Future<?> call : writers) {
                    call.get(60, TimeUnit.SECONDS);
                }
            } finally {
                done.set(true);
            }
            publishing.get(30, TimeUnit.SECONDS);
        }
        publisher.publishPending();

        List<Disruption> recorded = support.service.list();
        assertThat(recorded).hasSize(24);
        assertThat(disruptionIds(received())).containsExactlyInAnyOrderElementsOf(ids(recorded));
        assertThat(support.jdbc.sql("SELECT COUNT(*) FROM outbox_event WHERE published_at IS NULL")
                .query(Integer.class).single()).isZero();
    }

    private static void rolledBack(Draft draft) {
        support.transactions.executeWithoutResult(status -> {
            create(draft);
            status.setRollbackOnly();
        });
    }

    private static Disruption create(Draft draft) {
        return support.service.create(support.staff, draft.build()).disruption();
    }

    private static Set<String> ids(List<Disruption> disruptions) {
        return disruptions.stream().map(disruption -> disruption.id().toString()).collect(Collectors.toSet());
    }

    private static List<String> disruptionIds(List<JsonNode> events) {
        return events.stream().map(event -> event.get("data").get("disruptionId").asString()).toList();
    }

    private List<JsonNode> received() {
        List<JsonNode> events = new ArrayList<>();
        long wait = Duration.ofMillis(500).toMillis();
        for (Message message = rabbit.receive(queue, wait); message != null; message = rabbit.receive(queue, wait)) {
            events.add(JSON.readTree(message.getBody()));
        }
        return events;
    }
}
