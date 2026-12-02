package metro.ticketing.occupancy;

import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import metro.ticketing.events.EventsConfig;
import metro.ticketing.events.OutboxRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Counts a validation once (008 FR-002, FR-003, FR-006; research R-02, R-03): in one transaction it records the
 * validation, adds the boarding and writes the {@code OccupancyChanged} event to the outbox, or does nothing when
 * the validation was already counted.
 */
@Service
public class OccupancyCounter {

    /** What counting a validation did. */
    public enum Outcome { COUNTED, DUPLICATE }

    private final OccupancyRepository occupancy;
    private final OutboxRepository outbox;
    private final JsonMapper json;
    private final int capacity;
    private final Clock clock;

    public OccupancyCounter(OccupancyRepository occupancy, OutboxRepository outbox, JsonMapper json,
            @Value("${metro.occupancy.capacity:80}") int capacity) {
        this.occupancy = occupancy;
        this.outbox = outbox;
        this.json = json;
        this.capacity = capacity;
        this.clock = Clock.systemUTC();
    }

    @Transactional
    public Outcome count(TicketValidated validation) {
        Instant now = clock.instant();
        if (!occupancy.recordValidation(validation, now)) {
            return Outcome.DUPLICATE;
        }
        OccupancyRepository.TripCount count = occupancy.addBoarding(validation, capacity, now);
        UUID eventId = UUID.randomUUID();
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("tripId", count.tripId());
        data.put("serviceDate", count.serviceDate().toString());
        data.put("lineId", count.lineId());
        data.put("directionId", count.directionId());
        data.put("boardings", count.boardings());
        data.put("capacity", count.capacity());
        data.put("level", OccupancyLevel.of(count.boardings(), count.capacity()).name());
        data.put("causedBy", validation.validationId().toString());
        data.put("countedAt", now.toString());
        Map<String, Object> envelope = new LinkedHashMap<>();
        envelope.put("eventId", eventId.toString());
        envelope.put("eventType", "OccupancyChanged");
        envelope.put("version", 1);
        envelope.put("occurredAt", now.toString());
        envelope.put("producer", "ticketing");
        envelope.put("data", data);
        outbox.add(eventId, EventsConfig.OCCUPANCY_CHANGED, json.writeValueAsString(envelope), now);
        return Outcome.COUNTED;
    }
}
