package metro.ticketing.occupancy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import metro.ticketing.ContainersSupport;
import metro.ticketing.events.EventsConfig;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.AmqpAdmin;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The real path of US1 (research R-07): a TicketValidated message on RabbitMQ is counted once in PostgreSQL and
 * announced as OccupancyChanged through the outbox. core's timetable check is replaced by a mock.
 */
@SpringBootTest
class TicketValidatedFlowTest {

    private static final LocalDate DAY = LocalDate.of(2026, 12, 1);
    private static final Duration WAIT = Duration.ofSeconds(20);

    @DynamicPropertySource
    static void containers(DynamicPropertyRegistry registry) {
        ContainersSupport.register(registry);
    }

    @Autowired
    private RabbitTemplate rabbit;

    @Autowired
    private AmqpAdmin admin;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private JsonMapper json;

    @MockitoBean
    private TripCatalogue trips;

    private String changes;

    @BeforeEach
    void listenToOccupancyChanged() {
        when(trips.exists(anyString(), anyString(), any(), anyString())).thenReturn(true);
        changes = admin.declareQueue(new Queue("", false, true, false));
        admin.declareBinding(BindingBuilder.bind(new Queue(changes))
                .to(new TopicExchange(EventsConfig.EXCHANGE)).with(EventsConfig.OCCUPANCY_CHANGED));
    }

    @Test
    void countsAValidationAndPublishesOccupancyChanged() {
        String trip = "trip-" + UUID.randomUUID();
        UUID validation = UUID.randomUUID();

        publish(event(validation, trip));

        await().atMost(WAIT).until(() -> boardings(trip) == 1);
        JsonNode change = nextChange(trip);
        assertThat(change.get("eventType").asString()).isEqualTo("OccupancyChanged");
        assertThat(change.get("version").asInt()).isEqualTo(1);
        assertThat(change.get("producer").asString()).isEqualTo("ticketing");
        JsonNode data = change.get("data");
        assertThat(data.get("serviceDate").asString()).isEqualTo("2026-12-01");
        assertThat(data.get("lineId").asString()).isEqualTo("line-1");
        assertThat(data.get("directionId").asString()).isEqualTo("outbound");
        assertThat(data.get("boardings").asInt()).isEqualTo(1);
        assertThat(data.get("capacity").asInt()).isEqualTo(80);
        assertThat(data.get("level").asString()).isEqualTo("LOW");
        assertThat(data.get("causedBy").asString()).isEqualTo(validation.toString());
    }

    @Test
    void countsTheSameValidationOnce() {
        String trip = "trip-" + UUID.randomUUID();
        String message = event(UUID.randomUUID(), trip);

        for (int i = 0; i < 10; i++) {
            publish(message);
        }
        String other = "trip-" + UUID.randomUUID();
        publish(event(UUID.randomUUID(), other));

        // Messages of one queue are handled in order, so once the later message is counted the duplicates were seen.
        await().atMost(WAIT).until(() -> boardings(other) == 1);
        assertThat(boardings(trip)).isEqualTo(1);
        assertThat(jdbc.sql("SELECT count(*) FROM outbox_event WHERE payload -> 'data' ->> 'tripId' = :trip")
                .param("trip", trip).query(Long.class).single()).isEqualTo(1L);
    }

    @Test
    void levelFollowsTheCount() {
        String trip = "trip-" + UUID.randomUUID();
        for (int i = 0; i < 40; i++) {
            publish(event(UUID.randomUUID(), trip));
        }
        await().atMost(WAIT).until(() -> boardings(trip) == 40);
        List<String> levels = new ArrayList<>();
        await().atMost(WAIT).until(() -> {
            JsonNode change = nextChange(trip);
            levels.add(change.get("data").get("level").asString());
            return change.get("data").get("boardings").asInt() == 40;
        });
        assertThat(levels.get(levels.size() - 1)).isEqualTo("MEDIUM");
        assertThat(levels.get(levels.size() - 2)).isEqualTo("LOW");
    }

    @Test
    void keepsServiceDaysApart() {
        String trip = "trip-" + UUID.randomUUID();
        LocalDate nextDay = DAY.plusDays(1);

        publish(event(UUID.randomUUID(), trip));
        publish(event(UUID.randomUUID(), trip, nextDay));
        publish(event(UUID.randomUUID(), trip, nextDay));

        await().atMost(WAIT).until(() -> boardings(trip, nextDay) == 2);
        assertThat(boardings(trip)).isEqualTo(1);
    }

    @Test
    void countsAboveCapacity() {
        String trip = "trip-" + UUID.randomUUID();
        for (int i = 0; i < 81; i++) {
            publish(event(UUID.randomUUID(), trip));
        }
        await().atMost(WAIT).until(() -> boardings(trip) == 81);
        await().atMost(WAIT).until(() -> {
            JsonNode data = nextChange(trip).get("data");
            return data.get("boardings").asInt() == 81 && "HIGH".equals(data.get("level").asString());
        });
    }

    @Test
    void doesNotCountAnUnknownTripAndGoesOn() {
        String unknown = "trip-" + UUID.randomUUID();
        String known = "trip-" + UUID.randomUUID();
        when(trips.exists(anyString(), anyString(), any(), eq(unknown))).thenReturn(false);

        long before = deadLetters();

        publish(event(UUID.randomUUID(), unknown));
        publish(event(UUID.randomUUID(), known));

        await().atMost(WAIT).until(() -> boardings(known) == 1);
        assertThat(boardings(unknown)).isZero();
        assertThat(deadLetters()).isEqualTo(before);
    }

    @Test
    void sendsAMalformedMessageToTheDeadLetterQueue() {
        long before = deadLetters();
        publish("{\"eventType\":\"TicketValidated\",\"data\":{}}");

        await().atMost(WAIT).until(() -> deadLetters() == before + 1);
        rabbit.receive(EventsConfig.OCCUPANCY_DLQ, 1000);
        // Rejected at once: the trip check is never reached.
        verify(trips, times(0)).exists(anyString(), anyString(), any(), anyString());
    }

    @Test
    void retriesWhileCoreIsDownThenDeadLetters() {
        String trip = "trip-" + UUID.randomUUID();
        when(trips.exists(anyString(), anyString(), any(), eq(trip)))
                .thenThrow(new TripCatalogue.CoreUnavailableException("down", null));
        long before = deadLetters();

        publish(event(UUID.randomUUID(), trip));

        await().atMost(WAIT).until(() -> deadLetters() == before + 1);
        assertThat(boardings(trip)).isZero();
        // contracts/events.md section 3: the first attempt and at most 5 retries, then the dead-letter queue.
        verify(trips, times(6)).exists(anyString(), anyString(), any(), eq(trip));
        rabbit.receive(EventsConfig.OCCUPANCY_DLQ, 1000);
    }

    @Test
    void countsAValidationOnceCoreIsBack() {
        String trip = "trip-" + UUID.randomUUID();
        when(trips.exists(anyString(), anyString(), any(), eq(trip)))
                .thenThrow(new TripCatalogue.CoreUnavailableException("down", null))
                .thenReturn(true);

        publish(event(UUID.randomUUID(), trip));

        await().atMost(WAIT).until(() -> boardings(trip) == 1);
    }

    private void publish(String body) {
        MessageProperties properties = new MessageProperties();
        properties.setContentType(MessageProperties.CONTENT_TYPE_JSON);
        rabbit.send(EventsConfig.EXCHANGE, EventsConfig.TICKET_VALIDATED,
                new Message(body.getBytes(StandardCharsets.UTF_8), properties));
    }

    private static String event(UUID validationId, String tripId) {
        return event(validationId, tripId, DAY);
    }

    private static String event(UUID validationId, String tripId, LocalDate day) {
        String now = Instant.now().toString();
        return """
                {"eventId":"%s","eventType":"TicketValidated","version":1,"occurredAt":"%s","producer":"ticketing",
                 "data":{"validationId":"%s","validationRequestId":"%s","ticketId":"%s","ticketType":"SINGLE",
                         "tripId":"%s","serviceDate":"%s","lineId":"line-1","directionId":"outbound",
                         "stopId":"stop-portagem","validatedAt":"%s"}}
                """.formatted(UUID.randomUUID(), now, validationId, UUID.randomUUID(), UUID.randomUUID(), tripId,
                day, now);
    }

    private int boardings(String trip) {
        return boardings(trip, DAY);
    }

    private int boardings(String trip, LocalDate day) {
        return jdbc.sql("SELECT boardings FROM trip_occupancy WHERE trip_id = :trip AND service_date = :day")
                .param("trip", trip).param("day", day).query(Integer.class).optional().orElse(0);
    }

    private long deadLetters() {
        var info = admin.getQueueInfo(EventsConfig.OCCUPANCY_DLQ);
        return info == null ? 0 : info.getMessageCount();
    }

    /** The next OccupancyChanged of that trip on the test queue, skipping other tests' events. */
    private JsonNode nextChange(String trip) {
        long end = System.nanoTime() + WAIT.toNanos();
        while (System.nanoTime() < end) {
            Message message = rabbit.receive(changes, 1000);
            if (message != null) {
                JsonNode node = json.readTree(new String(message.getBody(), StandardCharsets.UTF_8));
                if (trip.equals(node.get("data").get("tripId").asString())) {
                    return node;
                }
            }
        }
        throw new AssertionError("No OccupancyChanged for " + trip);
    }
}
