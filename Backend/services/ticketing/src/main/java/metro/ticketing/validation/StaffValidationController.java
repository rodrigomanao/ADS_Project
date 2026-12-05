package metro.ticketing.validation;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import metro.ticketing.history.TicketHistory;
import metro.ticketing.security.ApiException;
import metro.ticketing.security.ErrorCode;
import metro.ticketing.tickets.Ticket;
import metro.ticketing.tickets.TicketRepository;
import metro.ticketing.tickets.TicketState;
import metro.ticketing.tickets.TicketTypeCode;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Ticket usage and validation activity for staff (007 US3, FR-011, FR-012; RF-12). No account identifier, name or
 * email is shown (A-04).
 */
@RestController
@RequestMapping("/api/v1/staff")
public class StaffValidationController {

    /** Most attempts listed at once (research V-10). */
    static final int MAX_ATTEMPTS = 500;

    public record ValidationActivity(LocalDate serviceDate, int accepted, int refused, boolean truncated,
            List<ValidationDecision> attempts) {
    }

    /** {@code name}, {@code pricePaidCents} and {@code stateChanges} were added by 011 (FR-005). */
    public record TicketUsage(UUID ticketId, TicketTypeCode ticketType, TicketState status, Instant purchasedAt,
            Instant expiresAt, List<ValidationDecision> attempts, String name, int pricePaidCents,
            List<TicketHistory.Change> stateChanges) {
    }

    private final ValidationRepository attempts;
    private final TicketRepository tickets;
    private final Clock clock;

    public StaffValidationController(ValidationRepository attempts, TicketRepository tickets, Clock clock) {
        this.attempts = attempts;
        this.tickets = tickets;
        this.clock = clock;
    }

    /** The attempts of a service day, newest first, with the totals of all that match (FR-011). */
    @GetMapping("/validations")
    @PreAuthorize("hasRole('STAFF')")
    public ValidationActivity activity(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate serviceDate,
            @RequestParam(required = false) String lineId, @RequestParam(required = false) String tripId,
            @RequestParam(required = false) ValidationResult result) {
        ValidationRepository.Filter filter =
                new ValidationRepository.Filter(serviceDate, blankAsAny(lineId), blankAsAny(tripId), result);
        List<ValidationDecision> listed = attempts.activity(filter, MAX_ATTEMPTS + 1).stream()
                .map(attempt -> ValidationDecision.of(attempt, null))
                .toList();
        ValidationRepository.Totals totals = attempts.totals(filter);
        boolean truncated = listed.size() > MAX_ATTEMPTS;
        return new ValidationActivity(serviceDate, totals.accepted(), totals.refused(), truncated,
                truncated ? listed.subList(0, MAX_ATTEMPTS) : listed);
    }

    /** One ticket, with its current state and every attempt that named it, oldest first (FR-012). */
    @GetMapping("/tickets/{ticketId}")
    @PreAuthorize("hasRole('STAFF')")
    public TicketUsage ticket(@PathVariable UUID ticketId) {
        Ticket ticket = tickets.findById(ticketId).orElseThrow(() -> new ApiException(ErrorCode.TICKET_NOT_FOUND));
        List<ValidationDecision> listed = attempts.ofTicket(ticketId).stream()
                .map(attempt -> ValidationDecision.of(attempt, null))
                .toList();
        Instant now = clock.instant();
        return new TicketUsage(ticket.id(), ticket.type(), ticket.stateAt(now), ticket.purchasedAt(),
                ticket.expiresAt(), listed, ticket.name(), ticket.pricePaidCents(),
                TicketHistory.changes(ticket, tickets.stateChanges(ticketId), now));
    }

    private static String blankAsAny(String value) {
        if (value == null) {
            return null;
        }
        if (value.length() > 255) {
            throw new ApiException(ErrorCode.INVALID_PARAMETER);
        }
        return value.isBlank() ? null : value;
    }
}
