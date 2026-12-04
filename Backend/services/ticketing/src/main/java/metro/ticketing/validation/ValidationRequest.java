package metro.ticketing.validation;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;

/**
 * One attempt to use a ticket (007 contracts/validation-api.yaml; Q-02). {@code lineId} and {@code directionId} find
 * the trip in core's timetables and are checked there (research V-02). The time is the server's.
 */
public record ValidationRequest(
        @NotNull UUID validationRequestId,
        @NotNull UUID ticketId,
        @NotBlank @Size(max = 255) String lineId,
        @NotBlank @Size(max = 255) String directionId,
        @NotBlank @Size(max = 255) String tripId,
        @NotBlank @Size(max = 255) String stopId) {
}
