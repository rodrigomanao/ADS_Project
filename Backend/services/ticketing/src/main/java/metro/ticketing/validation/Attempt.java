package metro.ticketing.validation;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import metro.ticketing.tickets.TicketTypeCode;

/**
 * A decided validation attempt, a row of {@code validation_attempt} (data-model.md). An accepted attempt is a
 * validation, and its {@code id} is the {@code validationId} of {@code TicketValidated}.
 *
 * @param ticketType null when the ticket was not found
 * @param reason     null if and only if the attempt was accepted
 */
public record Attempt(UUID id, UUID accountId, UUID validationRequestId, UUID ticketId, TicketTypeCode ticketType,
        String lineId, String directionId, String tripId, String stopId, LocalDate serviceDate,
        ValidationResult result, Reason reason, Instant decidedAt) {

    public boolean accepted() {
        return result == ValidationResult.ACCEPTED;
    }

    /** Whether a repeated request asks for the same thing as this attempt (007 FR-005). */
    public boolean sameAs(ValidationRequest request) {
        return ticketId.equals(request.ticketId()) && lineId.equals(request.lineId())
                && directionId.equals(request.directionId()) && tripId.equals(request.tripId())
                && stopId.equals(request.stopId());
    }
}
