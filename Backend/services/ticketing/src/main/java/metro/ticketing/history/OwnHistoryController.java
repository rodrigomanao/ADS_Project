package metro.ticketing.history;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import metro.ticketing.tickets.TicketRepository;
import metro.ticketing.tickets.TicketRepository.StateChange;
import metro.ticketing.validation.Attempt;
import metro.ticketing.validation.ValidationDecision;
import metro.ticketing.validation.ValidationRepository;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * The passenger's "my history" for tickets and validations (011 US2, FR-010, FR-011, FR-014). Everything is selected
 * by the token's subject, so another passenger's records are never read.
 */
@RestController
@RequestMapping("/api/v1/history")
public class OwnHistoryController {

    /** One page of the caller's attempts, accepted and refused (C-01). */
    public record OwnValidations(List<ValidationDecision> records, String before) {
    }

    private final TicketRepository tickets;
    private final ValidationRepository attempts;
    private final Clock clock;

    public OwnHistoryController(TicketRepository tickets, ValidationRepository attempts, Clock clock) {
        this.tickets = tickets;
        this.attempts = attempts;
        this.clock = clock;
    }

    /** Every ticket of the caller, newest first, with its changes of state. */
    @GetMapping("/tickets")
    @PreAuthorize("hasRole('PASSENGER')")
    public List<TicketHistory> tickets(@AuthenticationPrincipal Jwt token) {
        UUID account = UUID.fromString(token.getSubject());
        Instant now = clock.instant();
        Map<UUID, List<StateChange>> changes = tickets.stateChangesOfAccount(account);
        return tickets.ofAccount(account).stream()
                .map(ticket -> TicketHistory.of(ticket, changes.getOrDefault(ticket.id(), List.of()), now))
                .toList();
    }

    /** The caller's attempts, newest first, a page at a time. */
    @GetMapping("/validations")
    @PreAuthorize("hasRole('PASSENGER')")
    public OwnValidations validations(@AuthenticationPrincipal Jwt token,
            @RequestParam(required = false) String before) {
        Cursor cursor = Cursor.decode(before);
        List<Attempt> found = attempts.ofAccount(UUID.fromString(token.getSubject()),
                cursor == null ? null : cursor.at(), cursor == null ? null : cursor.id(),
                StaffHistoryController.PAGE + 1);
        return new OwnValidations(StaffHistoryController.page(found), StaffHistoryController.next(found));
    }
}
