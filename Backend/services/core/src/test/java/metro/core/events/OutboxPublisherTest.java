package metro.core.events;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.zaxxer.hikari.HikariDataSource;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;
import javax.sql.DataSource;
import metro.core.PooledDatabase;
import metro.core.RabbitTestSupport;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageDeliveryMode;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.rabbit.connection.CachingConnectionFactory;
import org.springframework.amqp.rabbit.core.RabbitAdmin;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DelegatingDataSource;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

/** 004 T029: the outbox goes to the broker at least once (FR-018; SC-004; P-08). The test runs the publisher. */
class OutboxPublisherTest {

    private static final String KEY = "disruption.created.v1";
    private static final Instant AT = Instant.parse("2026-12-03T09:40:00Z");
    private static final Instant NOW = Instant.parse("2026-12-03T09:40:01Z");

    private static HikariDataSource dataSource;
    private static JdbcClient jdbc;
    private static TransactionTemplate transactions;
    private static CachingConnectionFactory connections;
    private static RabbitTemplate rabbit;
    private static RabbitAdmin admin;

    private OutboxRepository outbox;
    private OutboxPublisher publisher;
    private String queue;

    @BeforeAll
    static void start() {
        dataSource = PooledDatabase.migrated();
        jdbc = JdbcClient.create(dataSource);
        transactions = new TransactionTemplate(new DataSourceTransactionManager(dataSource));
        connections = RabbitTestSupport.connections();
        rabbit = new RabbitTemplate(connections);
        admin = new RabbitAdmin(connections);
        admin.declareExchange(new TopicExchange("metro.events", true, false));
    }

    @AfterAll
    static void stop() {
        connections.destroy();
        dataSource.close();
    }

    @BeforeEach
    void clean() {
        jdbc.sql("TRUNCATE outbox_event").update();
        outbox = new OutboxRepository(jdbc);
        publisher = publisher(outbox);
        queue = "test." + UUID.randomUUID();
        bind(QueueBuilder.durable(queue).build());
    }

    /** A queue left bound could refuse or keep the messages of the next test. */
    @AfterEach
    void deleteQueue() {
        admin.deleteQueue(queue);
    }

    @Test
    void messageFollowsTheEnvelopeConvention() {
        UUID id = add(AT);

        publisher.publishPending();

        Message message = rabbit.receive(queue, 5000);
        assertThat(message).isNotNull();
        var properties = message.getMessageProperties();
        assertThat(properties.getReceivedExchange()).isEqualTo("metro.events");
        assertThat(properties.getReceivedRoutingKey()).isEqualTo(KEY);
        assertThat(properties.getReceivedDeliveryMode()).isEqualTo(MessageDeliveryMode.PERSISTENT);
        assertThat(properties.getMessageId()).isEqualTo(id.toString());
        assertThat(properties.getType()).isEqualTo("DisruptionCreated");
        assertThat(properties.getContentType()).isEqualTo("application/json");
        assertThat(properties.getContentEncoding()).isEqualTo("UTF-8");
        assertThat(new String(message.getBody(), StandardCharsets.UTF_8)).isEqualTo(payload(id));
        assertThat(published(id)).isEqualTo(NOW);
    }

    @Test
    void publishesOnce() {
        add(AT);
        publisher.publishPending();
        publisher.publishPending();

        assertThat(received()).hasSize(1);
    }

    @Test
    void pendingGoOutInTheOrderTheyWereRecorded() {
        UUID third = add(AT.plusSeconds(2));
        UUID first = add(AT);
        UUID second = add(AT.plusSeconds(1));

        publisher.publishPending();

        assertThat(received()).containsExactly(first, second, third);
    }

    @Test
    void moreThanOneBatchGoesOut() {
        List<UUID> all = IntStream.range(0, 120).mapToObj(i -> add(AT.plusMillis(i))).toList();

        publisher.publishPending();
        publisher.publishPending();

        assertThat(received()).containsExactlyElementsOf(all);
        assertThat(pending()).isZero();
    }

    @Test
    void uncommittedOrRolledBackIsNotPublished() {
        transactions.executeWithoutResult(status -> {
            add(AT);
            publisher(new OutboxRepository(JdbcClient.create(otherConnections()))).publishPending();
            status.setRollbackOnly();
        });
        publisher.publishPending();

        assertThat(received()).isEmpty();
    }

    /** A queue that refuses the message makes the broker answer "not confirmed". */
    @Test
    void refusedByTheBrokerStaysPending() {
        admin.deleteQueue(queue);
        bind(QueueBuilder.durable(queue).maxLength(1L).overflow(QueueBuilder.Overflow.rejectPublish).build());
        UUID first = add(AT);
        UUID second = add(AT.plusSeconds(1));

        publisher.publishPending();
        assertThat(published(first)).isNotNull();
        assertThat(published(second)).isNull();

        assertThat(received()).containsExactly(first);
        publisher.publishPending();
        assertThat(received()).containsExactly(second);
        assertThat(pending()).isZero();
    }

    /** Between the confirm and the mark: sent again, with the same id, for the consumer to recognise. */
    @Test
    void failureBeforeTheMarkSendsTheSameEventAgain() {
        UUID id = add(AT);
        OutboxPublisher failing = publisher(new OutboxRepository(jdbc) {
            @Override
            public void markPublished(UUID eventId, Instant publishedAt) {
                throw new IllegalStateException("database gone");
            }
        });
        assertThatThrownBy(failing::publishPending).hasMessage("database gone");
        assertThat(published(id)).isNull();

        publisher.publishPending();

        assertThat(received()).containsExactly(id, id);
        assertThat(pending()).isZero();
    }

    @Test
    void brokerStoppedKeepsTheEventsAndPublishesThemWhenItReturns() {
        UUID first = add(AT);
        UUID second;
        RabbitTestSupport.stopBroker();
        try {
            assertThatCode(publisher::publishPending).doesNotThrowAnyException();
            second = add(AT.plusSeconds(1));
            assertThatCode(publisher::publishPending).doesNotThrowAnyException();
            assertThat(pending()).isEqualTo(2);
        } finally {
            RabbitTestSupport.startBroker();
        }

        publisher.publishPending();
        assertThat(received()).containsExactly(first, second);
        publisher.publishPending();
        assertThat(received()).isEmpty();
        assertThat(pending()).isZero();
    }

    /** No queue is bound yet: the event is confirmed and reaches nobody (O-08). */
    @Test
    void withoutAQueueTheEventCountsAsPublished() {
        admin.deleteQueue(queue);
        UUID id = add(AT);

        publisher.publishPending();

        assertThat(published(id)).isNotNull();
    }

    private static OutboxPublisher publisher(OutboxRepository outbox) {
        return new OutboxPublisher(outbox, rabbit, JsonMapper.builder().build(), Clock.fixed(NOW, ZoneOffset.UTC));
    }

    /** The transaction of the test is bound to its data source; another wrapper gives another connection. */
    private static DataSource otherConnections() {
        return new DelegatingDataSource(dataSource);
    }

    private void bind(Queue declared) {
        admin.declareQueue(declared);
        Binding binding = BindingBuilder.bind(declared).to(new TopicExchange("metro.events")).with(KEY);
        admin.declareBinding(binding);
    }

    private UUID add(Instant createdAt) {
        UUID id = UUID.randomUUID();
        outbox.add(id, KEY, payload(id), createdAt);
        return id;
    }

    private static String payload(UUID id) {
        return "{\"eventId\":\"" + id + "\",\"eventType\":\"DisruptionCreated\",\"version\":1,"
                + "\"data\":{\"notice\":\"Câmara\"}}";
    }

    private List<UUID> received() {
        List<UUID> ids = new ArrayList<>();
        for (Message message = rabbit.receive(queue, 500); message != null; message = rabbit.receive(queue, 500)) {
            ids.add(UUID.fromString(message.getMessageProperties().getMessageId()));
        }
        return ids;
    }

    private static Instant published(UUID id) {
        return jdbc.sql("SELECT published_at FROM outbox_event WHERE event_id = :id").param("id", id)
                .query((row, n) -> row.getObject(1, OffsetDateTime.class)).optional()
                .map(OffsetDateTime::toInstant).orElse(null);
    }

    private static int pending() {
        return jdbc.sql("SELECT COUNT(*) FROM outbox_event WHERE published_at IS NULL").query(Integer.class).single();
    }
}
