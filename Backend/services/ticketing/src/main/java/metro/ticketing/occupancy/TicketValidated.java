package metro.ticketing.occupancy;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/**
 * The fields of a {@code TicketValidated} event that occupancy uses (008 contracts/ticket-validated.md, the
 * proposal to 007). Other fields of the event are ignored.
 */
public record TicketValidated(UUID validationId, String tripId, LocalDate serviceDate, String lineId,
        String directionId, Instant validatedAt) {

    /**
     * Reads the event's {@code data}.
     *
     * @throws IllegalArgumentException when a field occupancy needs is missing or malformed
     */
    public static TicketValidated from(JsonNode data) {
        try {
            return new TicketValidated(
                    UUID.fromString(text(data, "validationId")),
                    text(data, "tripId"),
                    LocalDate.parse(text(data, "serviceDate")),
                    text(data, "lineId"),
                    text(data, "directionId"),
                    Instant.parse(text(data, "validatedAt")));
        } catch (RuntimeException e) {
            throw new IllegalArgumentException("Malformed TicketValidated data", e);
        }
    }

    private static String text(JsonNode data, String field) {
        JsonNode value = data.get(field);
        if (value == null || !value.isString() || value.asString().isBlank()) {
            throw new IllegalArgumentException("Missing " + field);
        }
        return value.asString();
    }
}
