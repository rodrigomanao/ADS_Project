package metro.ticketing.validation;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import metro.ticketing.tickets.TicketTypeCode;

/**
 * A decision as the API shows it (contracts/validation-api.yaml). It never carries the account (A-04).
 *
 * @param id              the {@code validationId} when accepted
 * @param ticketExpiresAt the expiry of a pass after this decision; null otherwise or when unknown
 */
public record ValidationDecision(UUID id, UUID validationRequestId, UUID ticketId, TicketTypeCode ticketType,
        String lineId, String directionId, String tripId, String stopId, LocalDate serviceDate,
        ValidationResult result, Reason reason, Instant decidedAt, Instant ticketExpiresAt) {

    public static ValidationDecision of(Attempt attempt, Instant ticketExpiresAt) {
        return new ValidationDecision(attempt.id(), attempt.validationRequestId(), attempt.ticketId(),
                attempt.ticketType(), attempt.lineId(), attempt.directionId(), attempt.tripId(), attempt.stopId(),
                attempt.serviceDate(), attempt.result(), attempt.reason(), attempt.decidedAt(), ticketExpiresAt);
    }
}
