package metro.notification.events;

import java.util.Set;
import java.util.UUID;
import metro.notification.inbox.ScheduleChange;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The event {@code ScheduleChanged}, version 1 (schedule-changed.md of 003; contracts/schedule-consumer.md), in the
 * envelope of 008. Unknown fields are ignored.
 */
public record ScheduleChanged(UUID eventId, ScheduleChange change) {

    private static final Set<String> DAY_TYPES = Set.of("WEEKDAY", "SATURDAY", "SUNDAY_OR_HOLIDAY");
    private static final int IDENTIFIER_LENGTH = 255;

    /**
     * Reads a message.
     *
     * @throws IllegalArgumentException when it is not accepted
     */
    static ScheduleChanged read(JsonMapper json, byte[] body) {
        Envelope event = Envelope.read(json, body, "ScheduleChanged");
        JsonNode data = event.data();
        String dayType = Envelope.text(data, "serviceDayType");
        if (!DAY_TYPES.contains(dayType)) {
            throw Envelope.wrong("serviceDayType");
        }
        Envelope.instant(data, "createdAt");
        return new ScheduleChanged(event.eventId(), new ScheduleChange(identifier(data, "timetableVersionId"),
                identifier(data, "lineId"), identifier(data, "directionId"), dayType,
                Envelope.date(data, "effectiveFrom")));
    }

    private static String identifier(JsonNode data, String field) {
        String value = Envelope.text(data, field);
        if (value.length() > IDENTIFIER_LENGTH) {
            throw Envelope.wrong(field);
        }
        return value;
    }
}
