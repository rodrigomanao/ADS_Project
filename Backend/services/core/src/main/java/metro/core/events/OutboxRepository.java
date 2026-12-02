package metro.core.events;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The outbox table of core (004 data-model.md, P-08). */
@Repository
public class OutboxRepository {

    private final JdbcClient jdbc;

    public OutboxRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Stores an event to publish; call inside the transaction of the change it announces. */
    public void add(UUID eventId, String routingKey, String payload, Instant createdAt) {
        jdbc.sql("""
                        INSERT INTO outbox_event (event_id, routing_key, payload, created_at)
                        VALUES (:eventId, :routingKey, :payload, :createdAt)
                        """)
                .param("eventId", eventId)
                .param("routingKey", routingKey)
                .param("payload", payload)
                .param("createdAt", OffsetDateTime.ofInstant(createdAt, ZoneOffset.UTC))
                .update();
    }
}
