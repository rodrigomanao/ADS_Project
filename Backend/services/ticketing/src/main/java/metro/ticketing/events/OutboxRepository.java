package metro.ticketing.events;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The outbox table of ticketing (data-model.md, research R-03). */
@Repository
public class OutboxRepository {

    /** One event waiting to be published. */
    public record Pending(UUID eventId, String routingKey, String eventType, String payload) {
    }

    private final JdbcClient jdbc;

    public OutboxRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Stores an event to publish; call inside the transaction of the change it announces. */
    public void add(UUID eventId, String routingKey, String payload, Instant createdAt) {
        jdbc.sql("""
                        INSERT INTO outbox_event (event_id, routing_key, payload, created_at)
                        VALUES (:eventId, :routingKey, CAST(:payload AS jsonb), :createdAt)
                        """)
                .param("eventId", eventId)
                .param("routingKey", routingKey)
                .param("payload", payload)
                .param("createdAt", OffsetDateTime.ofInstant(createdAt, ZoneOffset.UTC))
                .update();
    }

    /** The oldest unpublished events, in the order they were written. */
    public List<Pending> unpublished(int limit) {
        return jdbc.sql("""
                        SELECT event_id, routing_key, payload ->> 'eventType' AS event_type, payload::text AS payload
                        FROM outbox_event
                        WHERE published_at IS NULL
                        ORDER BY created_at, event_id
                        LIMIT :limit
                        """)
                .param("limit", limit)
                .query((row, n) -> new Pending(row.getObject("event_id", UUID.class), row.getString("routing_key"),
                        row.getString("event_type"), row.getString("payload")))
                .list();
    }

    public void markPublished(UUID eventId, Instant publishedAt) {
        jdbc.sql("UPDATE outbox_event SET published_at = :publishedAt WHERE event_id = :eventId")
                .param("publishedAt", OffsetDateTime.ofInstant(publishedAt, ZoneOffset.UTC))
                .param("eventId", eventId)
                .update();
    }
}
