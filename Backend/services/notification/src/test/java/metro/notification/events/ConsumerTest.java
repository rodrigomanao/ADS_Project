package metro.notification.events;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import com.zaxxer.hikari.HikariDataSource;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.sql.SQLException;
import java.sql.SQLTransientConnectionException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;
import metro.notification.ContainersSupport;
import metro.notification.Link;
import metro.notification.NotificationApplication;
import metro.notification.TestTokens;
import metro.notification.inbox.Processing;
import metro.notification.network.TargetCopy;
import metro.notification.network.TargetKind;
import metro.notification.subscriptions.Subscription;
import metro.notification.subscriptions.SubscriptionRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.rabbit.connection.CachingConnectionFactory;
import org.springframework.amqp.rabbit.core.RabbitAdmin;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.web.server.servlet.context.ServletWebServerApplicationContext;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.dao.RecoverableDataAccessException;
import org.springframework.jdbc.BadSqlGrammarException;
import org.springframework.jdbc.CannotGetJdbcConnectionException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.transaction.TransactionSystemException;

/**
 * 009 T025: from the broker to the inbox, and what happens when a part fails (FR-009, FR-012, FR-014, FR-022; SC-002,
 * SC-003, SC-007; research P-08). The service reaches the database and the broker through links that a test can cut;
 * the test itself uses them directly.
 */
@SpringBootTest
@DirtiesContext // so that it stops consuming
@ExtendWith(OutputCaptureExtension.class)
class ConsumerTest {

    private static final String QUEUE = "notification.disruption-created";
    private static final String DEAD_LETTERS = QUEUE + ".dlq";
    private static final Link DATABASE = new Link("127.0.0.1",
            ContainersSupport.POSTGRES.getFirstMappedPort(), true);
    private static final Link BROKER =
            new Link(ContainersSupport.RABBIT.getHost(), ContainersSupport.RABBIT.getAmqpPort(), true);

    private static final CachingConnectionFactory DIRECT = broker();
    private static final RabbitTemplate RABBIT = new RabbitTemplate(DIRECT);
    private static final RabbitAdmin ADMIN = new RabbitAdmin(DIRECT);
    private static final JdbcClient JDBC = JdbcClient.create(database());

    @DynamicPropertySource
    static void containers(DynamicPropertyRegistry registry) {
        ContainersSupport.register(registry);
        through(DATABASE, BROKER).forEach((name, value) -> registry.add(name, () -> value));
    }

    @Autowired
    private SubscriptionRepository subscriptions;

    @MockitoSpyBean
    private Processing processing;

    private final String line = "l-" + UUID.randomUUID();
    private final UUID passenger = UUID.randomUUID();
    private final UUID disruption = UUID.randomUUID();

    @BeforeEach
    void subscribe() {
        TargetCopy copy = new TargetCopy("Line", List.of(line), List.of(), List.of(),
                new TargetCopy.Copy(Map.of(line, "Line"), List.of(), null, null, null, null, null));
        subscriptions.add(passenger, new Subscription(TargetKind.LINE, line, "Line", Instant.now()), copy);
        await().atMost(Duration.ofSeconds(30)).until(() -> consumers() > 0);
        ADMIN.purgeQueue(DEAD_LETTERS);
        clearInvocations(processing);
    }

    @AfterEach
    void restore() {
        DATABASE.restore();
        BROKER.restore();
        await().atMost(Duration.ofSeconds(90)).until(() -> waiting(QUEUE) == 0 && consumers() > 0);
    }

    /** They exist, durable, whether or not anybody is subscribed (004 O-08). */
    @Test
    void queueAndDeadLettersExistAfterTheStart() {
        assertThat(ADMIN.getQueueInfo(QUEUE)).isNotNull();
        assertThat(ADMIN.getQueueInfo(DEAD_LETTERS)).isNotNull();
        assertThat(queueSetting(QUEUE)).contains("true").contains(DEAD_LETTERS);
        assertThat(queueSetting(DEAD_LETTERS)).contains("true");
    }

    @Test
    void eventReachesTheInboxInLessThan10Seconds() {
        long start = System.nanoTime();

        publish(event(disruption, line));

        await().atMost(Duration.ofSeconds(10)).until(() -> notifications(disruption) == 1);
        assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(10));
        assertThat(JDBC.sql("""
                        SELECT account_id FROM notification.notification
                        WHERE change_id = :id AND content ->> 'notice' = 'Road works.'
                        """).param("id", disruption).query(UUID.class).list()).containsExactly(passenger);
        await().until(() -> waiting(QUEUE) == 0);
        assertThat(waiting(DEAD_LETTERS)).isZero();
    }

    @Test
    void eventsOfOtherKeysDoNotArrive() {
        RABBIT.send("metro.events", "disruption.created.v2", message(event(UUID.randomUUID(), line), "other"));
        publish(event(disruption, line));

        await().atMost(Duration.ofSeconds(10)).until(() -> notifications(disruption) == 1);
        verify(processing, times(1)).process(any(), any());
    }

    @Test
    void unknownLineMatchesNobodyAndIsNotAnError() {
        publish(event(disruption, "gone"));

        await().atMost(Duration.ofSeconds(10)).until(() -> processed(disruption) == 1);
        assertThat(notifications(disruption)).isZero();
        assertThat(waiting(DEAD_LETTERS)).isZero();
    }

    /** A second instance of the service consumes the same queue. */
    @Test
    void twoConsumersWithTheSameEventAtOnce() {
        try (ConfigurableApplicationContext second = instance(DATABASE, BROKER)) {
            await().atMost(Duration.ofSeconds(30)).until(() -> consumers() == 2);
            for (int round = 0; round < 10; round++) {
                UUID id = UUID.randomUUID();
                for (int i = 0; i < 10; i++) {
                    publish(event(id, line));
                }
                await().atMost(Duration.ofSeconds(20)).until(() -> waiting(QUEUE) == 0 && notifications(id) == 1);
            }
            assertThat(second.isRunning()).isTrue();
        }
        assertThat(JDBC.sql("""
                        SELECT count(*) FROM (SELECT change_id FROM notification.notification
                            WHERE account_id = :account GROUP BY change_id HAVING count(*) = 1) AS once
                        """).param("account", passenger).query(Integer.class).single()).isEqualTo(10);
        assertThat(waiting(DEAD_LETTERS)).isZero();
    }

    /** Committed, and then the connection to the broker is lost before the acknowledgement. */
    @RepeatedTest(3)
    void committedAndThenTheAcknowledgementIsLost() {
        doAnswer(call -> {
            Object result = call.callRealMethod();
            BROKER.drop();
            return result;
        }).doCallRealMethod().when(processing).process(any(), any());

        publish(event(disruption, line));

        await().atMost(Duration.ofSeconds(30)).untilAsserted(() -> verify(processing, times(2))
                .process(any(), argThat(read -> read.id().equals(disruption))));
        await().atMost(Duration.ofSeconds(30)).until(() -> consumers() > 0 && waiting(QUEUE) == 0);
        assertThat(notifications(disruption)).isEqualTo(1);
        assertThat(waiting(DEAD_LETTERS)).isZero();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "not json", "{}", "[]", "{\"eventId\":\"x\"}"})
    void malformedGoesToTheDeadLettersAtOnceAndTheNextIsProcessed(String body, CapturedOutput output) {
        String name = "event-" + UUID.randomUUID();
        long start = System.nanoTime();

        RABBIT.send("metro.events", "disruption.created.v1", message(body, name));
        publish(event(disruption, line));

        await().atMost(Duration.ofSeconds(10)).until(() -> notifications(disruption) == 1);
        await().atMost(Duration.ofSeconds(10)).until(() -> waiting(DEAD_LETTERS) == 1);
        assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(5));
        assertThat(output.toString().lines()).anyMatch(text -> text.contains("ERROR") && text.contains(name));
        assertThat(new String(RABBIT.receive(DEAD_LETTERS, 1000).getBody(), StandardCharsets.UTF_8)).isEqualTo(body);
        verify(processing, times(1)).process(any(), any());
    }

    /** An event that can be read in part is named by its own identifier. */
    @Test
    void refusedEventIsNamedInTheLog(CapturedOutput output) {
        UUID event = UUID.randomUUID();
        publish(event(event, disruption, line).replace("\"DELAY\"", "\"SCHEDULE\""));

        await().atMost(Duration.ofSeconds(10)).until(() -> waiting(DEAD_LETTERS) == 1);
        assertThat(output.toString().lines())
                .anyMatch(text -> text.contains("ERROR") && text.contains(event.toString()));
    }

    static Stream<RuntimeException> temporary() {
        SQLException sql = new SQLTransientConnectionException("no connection", "08001");
        return Stream.of(
                new QueryTimeoutException("timeout"),
                new CannotAcquireLockException("deadlock"),
                new RecoverableDataAccessException("recoverable"),
                new DataAccessResourceFailureException("down"),
                new CannotGetJdbcConnectionException("down", sql),
                new CannotCreateTransactionException("down", sql),
                new TransactionSystemException("commit failed", sql),
                new IllegalStateException("wrapped", new DataAccessResourceFailureException("down")));
    }

    @ParameterizedTest
    @MethodSource("temporary")
    void temporaryFailureOfTheDatabaseIsTriedAgain(RuntimeException failure) {
        doThrow(failure).doCallRealMethod().when(processing).process(any(), any());

        publish(event(disruption, line));

        await().atMost(Duration.ofSeconds(10)).until(() -> notifications(disruption) == 1);
        verify(processing, times(2)).process(any(), any());
        assertThat(waiting(DEAD_LETTERS)).isZero();
    }

    static Stream<RuntimeException> permanent() {
        return Stream.of(
                new DataIntegrityViolationException("constraint"),
                new BadSqlGrammarException("task", "SELECT", new SQLException("wrong", "42601")),
                new CannotCreateTransactionException("not SQL"),
                new TransactionSystemException("not SQL", new IllegalStateException()),
                new IllegalStateException("bug"),
                new NullPointerException());
    }

    @ParameterizedTest
    @MethodSource("permanent")
    void anyOtherFailureGoesToTheDeadLettersAtOnce(RuntimeException failure, CapturedOutput output) {
        doThrow(failure).doCallRealMethod().when(processing).process(any(), any());
        UUID event = UUID.randomUUID();
        UUID next = UUID.randomUUID();

        publish(event(event, disruption, line));
        publish(event(next, line));

        await().atMost(Duration.ofSeconds(10)).until(() -> notifications(next) == 1);
        await().atMost(Duration.ofSeconds(10)).until(() -> waiting(DEAD_LETTERS) == 1);
        verify(processing, times(2)).process(any(), any());
        assertThat(processed(disruption)).isZero();
        assertThat(output.toString().lines())
                .anyMatch(text -> text.contains("ERROR") && text.contains(event.toString()));
    }

    /** Operators move a dead letter back to the queue: it is processed as any other (P-08). */
    @Test
    void deadLetterMovedBackIsProcessed() {
        doThrow(new IllegalStateException("bug")).doCallRealMethod().when(processing).process(any(), any());
        publish(event(disruption, line));
        await().atMost(Duration.ofSeconds(10)).until(() -> waiting(DEAD_LETTERS) == 1);

        RABBIT.send("", QUEUE, RABBIT.receive(DEAD_LETTERS, 1000));

        await().atMost(Duration.ofSeconds(10)).until(() -> notifications(disruption) == 1);
    }

    /** The broker gives the message again while the first delivery is still waiting for the database. */
    @Test
    void deliveredAgainWhileWaiting() throws Exception {
        CountDownLatch failed = new CountDownLatch(1);
        doAnswer(call -> {
            failed.countDown();
            throw new DataAccessResourceFailureException("down");
        }).doCallRealMethod().when(processing).process(any(), any());
        publish(event(disruption, line));
        assertThat(failed.await(10, TimeUnit.SECONDS)).isTrue();

        BROKER.drop();

        await().atMost(Duration.ofSeconds(30)).until(() -> notifications(disruption) == 1);
        await().atMost(Duration.ofSeconds(30)).untilAsserted(() -> verify(processing, times(3))
                .process(any(), argThat(read -> read.id().equals(disruption))));
        await().atMost(Duration.ofSeconds(30)).until(() -> waiting(QUEUE) == 0);
        assertThat(notifications(disruption)).isEqualTo(1);
        assertThat(waiting(DEAD_LETTERS)).isZero();
    }

    /** SC-007: longer than the retries of 008, about 25 seconds, after which 008 would give up. */
    @Test
    void databaseStoppedForLongerThanTheRetriesOf008LosesNothing() throws Exception {
        List<UUID> disruptions = new ArrayList<>();
        DATABASE.cut();
        long start = System.nanoTime();
        for (int i = 0; i < 5; i++) {
            disruptions.add(UUID.randomUUID());
            publish(event(disruptions.get(i), line));
        }
        await().during(Duration.ofSeconds(45)).atMost(Duration.ofSeconds(50))
                .until(() -> waiting(DEAD_LETTERS) == 0);
        assertThat(Duration.ofNanos(System.nanoTime() - start)).isGreaterThan(Duration.ofSeconds(44));
        assertThat(disruptions).allSatisfy(id -> assertThat(notifications(id)).isZero());

        DATABASE.restore();

        for (UUID id : disruptions) {
            await().atMost(Duration.ofSeconds(60)).until(() -> notifications(id) == 1);
        }
        await().atMost(Duration.ofSeconds(10)).until(() -> waiting(QUEUE) == 0);
        assertThat(waiting(DEAD_LETTERS)).isZero();
    }

    /** The connection is lost in the middle of the processing, after the claim. */
    @Test
    void databaseLostInTheMiddleOfTheProcessing() {
        doAnswer(call -> {
            DATABASE.cut();
            Thread.ofVirtual().start(() -> {
                sleep();
                DATABASE.restore();
            });
            return call.callRealMethod();
        }).doCallRealMethod().when(processing).process(any(), any());

        publish(event(disruption, line));

        await().atMost(Duration.ofSeconds(30)).until(() -> notifications(disruption) == 1);
        assertThat(waiting(DEAD_LETTERS)).isZero();
    }

    /** Nobody closes the connection: without a limit the consumer would wait for ever. */
    @Test
    void databaseThatStopsAnsweringInTheMiddleOfTheProcessing() {
        doAnswer(call -> {
            DATABASE.silence();
            return call.callRealMethod();
        }).doCallRealMethod().when(processing).process(any(), any());

        publish(event(disruption, line));

        await().atMost(Duration.ofSeconds(90)).until(() -> notifications(disruption) == 1);
        assertThat(waiting(DEAD_LETTERS)).isZero();
    }

    /** Announced while the service cannot reach the broker, which keeps it (FR-022). */
    @Test
    void brokerStoppedAndBack() {
        BROKER.cut();
        publish(event(disruption, line));
        await().during(Duration.ofSeconds(3)).atMost(Duration.ofSeconds(5))
                .until(() -> notifications(disruption) == 0);

        BROKER.restore();

        await().atMost(Duration.ofSeconds(30)).until(() -> notifications(disruption) == 1);
    }

    /** With no broker the service starts and answers, and consumes when there is one. */
    @Test
    void startsAndAnswersWithNoBroker() throws Exception {
        Link broker = new Link(ContainersSupport.RABBIT.getHost(), ContainersSupport.RABBIT.getAmqpPort(), false);
        try (ConfigurableApplicationContext alone = instance(DATABASE, broker)) {
            int port = ((ServletWebServerApplicationContext) alone).getWebServer().getPort();
            assertThat(status(port, "/health")).isEqualTo(200);
            assertThat(status(port, "/api/v1/subscriptions")).isEqualTo(200);

            BROKER.cut(); // only the other one can consume
            broker.restore();
            publish(event(disruption, line));

            await().atMost(Duration.ofSeconds(30)).until(() -> notifications(disruption) == 1);
        } finally {
            broker.cut();
        }
    }

    private static int status(int port, String path) throws Exception {
        HttpRequest request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("Authorization", "Bearer " + TestTokens.passenger(UUID.randomUUID().toString()))
                .timeout(Duration.ofSeconds(5)).build();
        try (HttpClient client = HttpClient.newHttpClient()) {
            return client.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
        }
    }

    private static void sleep() {
        try {
            Thread.sleep(2500);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    /** Another instance of the service. */
    private static ConfigurableApplicationContext instance(Link database, Link broker) {
        List<String> arguments = new ArrayList<>();
        arguments.add("--server.port=0");
        arguments.add("--spring.datasource.username=" + ContainersSupport.POSTGRES.getUsername());
        arguments.add("--spring.datasource.password=" + ContainersSupport.POSTGRES.getPassword());
        arguments.add("--spring.rabbitmq.username=" + ContainersSupport.RABBIT.getAdminUsername());
        arguments.add("--spring.rabbitmq.password=" + ContainersSupport.RABBIT.getAdminPassword());
        arguments.add("--metro.jwt.public-key=" + TestTokens.publicKeyPem());
        through(database, broker).forEach((name, value) -> arguments.add("--" + name + "=" + value));
        return new SpringApplicationBuilder(NotificationApplication.class).run(arguments.toArray(String[]::new));
    }

    private static Map<String, Object> through(Link database, Link broker) {
        return Map.of(
                "spring.datasource.url", "jdbc:postgresql://127.0.0.1:" + database.port() + "/"
                        + ContainersSupport.POSTGRES.getDatabaseName(),
                "spring.datasource.hikari.connection-timeout", 2000,
                "spring.rabbitmq.host", "127.0.0.1",
                "spring.rabbitmq.port", broker.port(),
                "spring.rabbitmq.listener.simple.auto-startup", true);
    }

    /** A pool: a connection for each query of the waits would be hundreds. */
    private static HikariDataSource database() {
        HikariDataSource direct = new HikariDataSource();
        direct.setJdbcUrl(ContainersSupport.POSTGRES.getJdbcUrl().replace("//localhost:", "//127.0.0.1:"));
        direct.setUsername(ContainersSupport.POSTGRES.getUsername());
        direct.setPassword(ContainersSupport.POSTGRES.getPassword());
        direct.setMaximumPoolSize(2);
        return direct;
    }

    private static CachingConnectionFactory broker() {
        CachingConnectionFactory factory = new CachingConnectionFactory(
                ContainersSupport.RABBIT.getHost(), ContainersSupport.RABBIT.getAmqpPort());
        factory.setUsername(ContainersSupport.RABBIT.getAdminUsername());
        factory.setPassword(ContainersSupport.RABBIT.getAdminPassword());
        return factory;
    }

    private static void publish(String event) {
        RABBIT.send("metro.events", "disruption.created.v1", message(event, UUID.randomUUID().toString()));
    }

    private static Message message(String body, String id) {
        MessageProperties properties = new MessageProperties();
        properties.setContentType(MessageProperties.CONTENT_TYPE_JSON);
        properties.setMessageId(id);
        return new Message(body.getBytes(StandardCharsets.UTF_8), properties);
    }

    private static String event(UUID disruption, String line) {
        return event(UUID.randomUUID(), disruption, line);
    }

    private static String event(UUID event, UUID disruption, String line) {
        return """
                {"eventId":"%s","eventType":"DisruptionCreated","version":1,"occurredAt":"2026-12-03T09:40:00Z",
                 "producer":"core","data":{"disruptionId":"%s","type":"DELAY","scope":"LINE","lineId":"%s",
                 "periodStart":"2026-12-03T10:00:00Z","periodEnd":"2026-12-03T12:00:00Z","delayMinutes":10,
                 "notice":"Road works.","createdAt":"2026-12-03T09:40:00Z"}}
                """.formatted(event, disruption, line);
    }

    private static int notifications(UUID disruption) {
        return JDBC.sql("SELECT count(*) FROM notification.notification WHERE change_id = :id")
                .param("id", disruption).query(Integer.class).single();
    }

    private static int processed(UUID disruption) {
        return JDBC.sql("SELECT count(*) FROM notification.processed_change WHERE change_id = :id")
                .param("id", disruption).query(Integer.class).single();
    }

    /** Messages waiting or delivered and not acknowledged. */
    private static int waiting(String queue) {
        if (queue.equals(DEAD_LETTERS)) { // nobody consumes it
            return ADMIN.getQueueInfo(queue) == null ? 0 : (int) ADMIN.getQueueInfo(queue).getMessageCount();
        }
        return list("messages").lines().filter(text -> text.startsWith(queue + "\t"))
                .mapToInt(text -> Integer.parseInt(text.split("\t")[1].trim())).findFirst().orElseThrow();
    }

    private static int consumers() {
        return ADMIN.getQueueInfo(QUEUE) == null ? 0 : (int) ADMIN.getQueueInfo(QUEUE).getConsumerCount();
    }

    private static String queueSetting(String queue) {
        return list("durable arguments").lines().filter(text -> text.startsWith(queue + "\t")).findFirst()
                .orElseThrow();
    }

    private static String list(String columns) {
        try {
            List<String> command = new ArrayList<>(List.of("rabbitmqctl", "-q", "list_queues", "name"));
            command.addAll(List.of(columns.split(" ")));
            return ContainersSupport.RABBIT.execInContainer(command.toArray(String[]::new)).getStdout();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
