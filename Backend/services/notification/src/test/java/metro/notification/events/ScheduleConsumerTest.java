package metro.notification.events;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import com.zaxxer.hikari.HikariDataSource;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
import metro.notification.ContainersSupport;
import metro.notification.Link;
import metro.notification.inbox.Processing;
import metro.notification.inbox.ScheduleProcessing;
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
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.rabbit.connection.CachingConnectionFactory;
import org.springframework.amqp.rabbit.core.RabbitAdmin;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

/**
 * 009 T049: timetable changes from the broker to the inbox, beside the disruptions, and what happens when a part fails
 * (contracts/schedule-consumer.md; FR-014, FR-022, FR-024; SC-002, SC-003, SC-007). As {@link ConsumerTest}.
 */
@SpringBootTest
@DirtiesContext // so that it stops consuming
@ExtendWith(OutputCaptureExtension.class)
class ScheduleConsumerTest {

    private static final String QUEUE = "notification.schedule-changed";
    private static final String DEAD_LETTERS = QUEUE + ".dlq";
    private static final String KEY = "schedule.changed.v1";
    private static final String OTHER_QUEUE = "notification.disruption-created";
    private static final String OTHER_DEAD_LETTERS = OTHER_QUEUE + ".dlq";
    private static final String OTHER_KEY = "disruption.created.v1";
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
    private ScheduleProcessing processing;

    @MockitoSpyBean
    private Processing disruptions;

    private final String line = "l-" + UUID.randomUUID();
    private final UUID passenger = UUID.randomUUID();
    private final String version = "v-" + UUID.randomUUID();

    @BeforeEach
    void subscribe() {
        TargetCopy copy = new TargetCopy("Line", List.of(line), List.of(), List.of(),
                new TargetCopy.Copy(Map.of(line, "Line"), List.of(), null, null, null, null, null));
        subscriptions.add(passenger, new Subscription(TargetKind.LINE, line, "Line", Instant.now()), copy);
        await().atMost(Duration.ofSeconds(30)).until(ScheduleConsumerTest::consuming);
        ADMIN.purgeQueue(DEAD_LETTERS);
        ADMIN.purgeQueue(OTHER_DEAD_LETTERS);
        clearInvocations(processing, disruptions);
    }

    @AfterEach
    void restore() {
        DATABASE.restore();
        BROKER.restore();
        await().atMost(Duration.ofSeconds(90))
                .until(() -> waiting(QUEUE) == 0 && waiting(OTHER_QUEUE) == 0 && consuming());
    }

    /** Durable, whether or not anybody is subscribed. */
    @Test
    void queueAndDeadLettersExistAfterTheStart() {
        assertThat(queueSetting(QUEUE)).contains("true").contains(DEAD_LETTERS);
        assertThat(queueSetting(DEAD_LETTERS)).contains("true");
    }

    @Test
    void eventReachesTheInboxInLessThan10Seconds() {
        long start = System.nanoTime();

        publish(event(version));

        await().atMost(Duration.ofSeconds(10)).until(() -> notifications(version) == 1);
        assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(10));
        assertThat(JDBC.sql("""
                        SELECT account_id FROM notification.notification JOIN notification.schedule_change
                            USING (change_id)
                        WHERE timetable_version_id = :version AND content ->> 'type' = 'SCHEDULE'
                            AND content ->> 'effectiveFrom' = '2026-12-14'
                        """).param("version", version).query(UUID.class).list()).containsExactly(passenger);
        await().until(() -> waiting(QUEUE) == 0);
        assertThat(waiting(DEAD_LETTERS)).isZero();
    }

    @Test
    void eventsOfOtherKeysDoNotArrive() {
        RABBIT.send("metro.events", "schedule.changed.v2", message(event("other-" + version), "other"));
        publish(event(version));

        await().atMost(Duration.ofSeconds(10)).until(() -> notifications(version) == 1);
        verify(processing, times(1)).process(any(), any());
    }

    @Test
    void unknownLineMatchesNobodyAndIsNotAnError() {
        publish(event(version).replace(line, "gone"));

        await().atMost(Duration.ofSeconds(10)).until(() -> stored(version) == 1);
        assertThat(notifications(version)).isZero();
        assertThat(waiting(DEAD_LETTERS)).isZero();
    }

    /** The same change ten times, each with another eventId. */
    @Test
    void repeatedIsOneNotification() {
        for (int i = 0; i < 10; i++) {
            publish(event(version));
        }

        await().atMost(Duration.ofSeconds(20)).until(() -> waiting(QUEUE) == 0 && notifications(version) == 1);
        verify(processing, times(10)).process(any(), any());
        assertThat(waiting(DEAD_LETTERS)).isZero();
    }

    /** A bad event goes to the dead letters of its own queue, and the next of both queues are processed. */
    @ParameterizedTest
    @ValueSource(strings = {"", "not json", "{}", "[]", "{\"eventId\":\"x\"}"})
    void malformedGoesToItsDeadLettersAtOnce(String body, CapturedOutput output) {
        String name = "event-" + UUID.randomUUID();
        UUID disruption = UUID.randomUUID();

        RABBIT.send("metro.events", KEY, message(body, name));
        publish(event(version));
        publishDisruption(disruption);

        await().atMost(Duration.ofSeconds(10)).until(() -> notifications(version) == 1
                && notifications(disruption) == 1 && waiting(DEAD_LETTERS) == 1);
        assertThat(output.toString().lines()).anyMatch(text -> text.contains("ERROR") && text.contains(name)
                && text.contains(DEAD_LETTERS));
        assertThat(new String(RABBIT.receive(DEAD_LETTERS, 1000).getBody(), StandardCharsets.UTF_8)).isEqualTo(body);
        assertThat(waiting(OTHER_DEAD_LETTERS)).isZero();
        verify(processing, times(1)).process(any(), any());
    }

    /** Each queue accepts its own type of event only. */
    @Test
    void eventOfTheOtherTypeIsNotAccepted() {
        RABBIT.send("metro.events", OTHER_KEY, message(event(version), "a"));
        RABBIT.send("metro.events", KEY, message(disruption(UUID.randomUUID()), "b"));

        await().atMost(Duration.ofSeconds(10))
                .until(() -> waiting(DEAD_LETTERS) == 1 && waiting(OTHER_DEAD_LETTERS) == 1);
        assertThat(stored(version)).isZero();
    }

    /** A queue whose events wait for the database does not stop the other one. */
    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void oneQueueThatWaitsDoesNotStopTheOther(boolean scheduleWaits) {
        UUID disruption = UUID.randomUUID();
        RuntimeException down = new DataAccessResourceFailureException("down");
        if (scheduleWaits) {
            doThrow(down, down, down).doCallRealMethod().when(processing).process(any(), any());
        } else {
            doThrow(down, down, down).doCallRealMethod().when(disruptions).process(any(), any());
        }
        publish(event(version));
        publishDisruption(disruption);

        await().atMost(Duration.ofSeconds(5)).until(() ->
                scheduleWaits ? notifications(disruption) == 1 : notifications(version) == 1);
        assertThat(scheduleWaits ? notifications(version) : notifications(disruption)).isZero();

        await().atMost(Duration.ofSeconds(30))
                .until(() -> notifications(version) == 1 && notifications(disruption) == 1);
        assertThat(waiting(DEAD_LETTERS) + waiting(OTHER_DEAD_LETTERS)).isZero();
    }

    @Test
    void anyOtherFailureGoesToTheDeadLettersAndCanBeMovedBack(CapturedOutput output) {
        doThrow(new IllegalStateException("bug")).doCallRealMethod().when(processing).process(any(), any());
        publish(event(version));
        await().atMost(Duration.ofSeconds(10)).until(() -> waiting(DEAD_LETTERS) == 1);
        assertThat(stored(version)).isZero();
        assertThat(output.toString()).contains("ERROR");

        RABBIT.send("", QUEUE, RABBIT.receive(DEAD_LETTERS, 1000));

        await().atMost(Duration.ofSeconds(10)).until(() -> notifications(version) == 1);
    }

    /** Committed, and then the connection to the broker is lost before the acknowledgement. */
    @RepeatedTest(3)
    void committedAndThenTheAcknowledgementIsLost() {
        doAnswer(call -> {
            Object result = call.callRealMethod();
            BROKER.drop();
            return result;
        }).doCallRealMethod().when(processing).process(any(), any());

        publish(event(version));

        await().atMost(Duration.ofSeconds(30))
                .untilAsserted(() -> verify(processing, times(2)).process(any(), any()));
        await().atMost(Duration.ofSeconds(30)).until(() -> consuming() && waiting(QUEUE) == 0);
        assertThat(notifications(version)).isEqualTo(1);
        assertThat(waiting(DEAD_LETTERS)).isZero();
    }

    /** SC-007, with events of both queues. */
    @Test
    void databaseStoppedForLongerThanTheRetriesOf008LosesNothing() {
        List<UUID> others = new ArrayList<>();
        DATABASE.cut();
        for (int i = 0; i < 3; i++) {
            others.add(UUID.randomUUID());
            publish(event(version + i));
            publishDisruption(others.get(i));
        }
        await().during(Duration.ofSeconds(45)).atMost(Duration.ofSeconds(50))
                .until(() -> waiting(DEAD_LETTERS) + waiting(OTHER_DEAD_LETTERS) == 0);

        DATABASE.restore();

        for (int i = 0; i < 3; i++) {
            int number = i;
            await().atMost(Duration.ofSeconds(60)).until(() -> notifications(version + number) == 1
                    && notifications(others.get(number)) == 1);
        }
        assertThat(waiting(DEAD_LETTERS) + waiting(OTHER_DEAD_LETTERS)).isZero();
    }

    /** Announced while the service cannot reach the broker, which keeps it (FR-022). */
    @Test
    void brokerStoppedAndBack() {
        BROKER.cut();
        publish(event(version));
        await().during(Duration.ofSeconds(3)).atMost(Duration.ofSeconds(5)).until(() -> notifications(version) == 0);

        BROKER.restore();

        await().atMost(Duration.ofSeconds(30)).until(() -> notifications(version) == 1);
    }

    private static void publish(String event) {
        RABBIT.send("metro.events", KEY, message(event, UUID.randomUUID().toString()));
    }

    private void publishDisruption(UUID id) {
        RABBIT.send("metro.events", OTHER_KEY, message(disruption(id), UUID.randomUUID().toString()));
    }

    private String event(String ofVersion) {
        return """
                {"eventId":"%s","eventType":"ScheduleChanged","version":1,"occurredAt":"2026-12-04T15:00:00Z",
                 "producer":"core","data":{"timetableVersionId":"%s","lineId":"%s","directionId":"outbound",
                 "serviceDayType":"WEEKDAY","effectiveFrom":"2026-12-14","createdAt":"2026-12-04T15:00:00Z"}}
                """.formatted(UUID.randomUUID(), ofVersion, line);
    }

    private String disruption(UUID id) {
        return """
                {"eventId":"%s","eventType":"DisruptionCreated","version":1,"occurredAt":"2026-12-03T09:40:00Z",
                 "producer":"core","data":{"disruptionId":"%s","type":"DELAY","scope":"LINE","lineId":"%s",
                 "periodStart":"2026-12-03T10:00:00Z","periodEnd":"2026-12-03T12:00:00Z","delayMinutes":10,
                 "notice":"Road works.","createdAt":"2026-12-03T09:40:00Z"}}
                """.formatted(UUID.randomUUID(), id, line);
    }

    private static int notifications(String version) {
        return JDBC.sql("""
                        SELECT count(*) FROM notification.notification JOIN notification.schedule_change
                            USING (change_id) WHERE timetable_version_id = :version
                        """).param("version", version).query(Integer.class).single();
    }

    private static int stored(String version) {
        return JDBC.sql("SELECT count(*) FROM notification.schedule_change WHERE timetable_version_id = :version")
                .param("version", version).query(Integer.class).single();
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

    private static Message message(String body, String id) {
        MessageProperties properties = new MessageProperties();
        properties.setContentType(MessageProperties.CONTENT_TYPE_JSON);
        properties.setMessageId(id);
        return new Message(body.getBytes(StandardCharsets.UTF_8), properties);
    }

    private static int notifications(UUID disruption) {
        return JDBC.sql("SELECT count(*) FROM notification.notification WHERE change_id = :id")
                .param("id", disruption).query(Integer.class).single();
    }

    /** Messages waiting or delivered and not acknowledged. */
    private static int waiting(String queue) {
        if (queue.endsWith(".dlq")) { // nobody consumes it
            return ADMIN.getQueueInfo(queue) == null ? 0 : (int) ADMIN.getQueueInfo(queue).getMessageCount();
        }
        return list("messages").lines().filter(text -> text.startsWith(queue + "\t"))
                .mapToInt(text -> Integer.parseInt(text.split("\t")[1].trim())).findFirst().orElseThrow();
    }

    private static boolean consuming() {
        return Stream.of(QUEUE, OTHER_QUEUE).allMatch(queue -> ADMIN.getQueueInfo(queue) != null
                && ADMIN.getQueueInfo(queue).getConsumerCount() > 0);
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
