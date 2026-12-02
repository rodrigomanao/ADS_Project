package metro.ticketing.events;

import java.time.Instant;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/**
 * The envelope every domain event travels in (008 contracts/events.md, section 2). {@code data} is defined by
 * each event's contract; unknown fields are ignored.
 */
public record EventEnvelope(UUID eventId, String eventType, int version, Instant occurredAt, String producer,
        JsonNode data) {

    /** True when every field of the envelope is present. */
    public boolean complete() {
        return eventId != null && eventType != null && version > 0 && occurredAt != null && producer != null
                && data != null && data.isObject();
    }
}
