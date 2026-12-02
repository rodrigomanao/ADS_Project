package metro.ticketing.tickets;

import jakarta.validation.Valid;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Tickets of the signed-in passenger (006 tickets-api.yaml). The account is always the subject of the token, and no
 * operation takes a ticket identifier, so nobody reaches another passenger's tickets (FR-009, P-11).
 */
@RestController
@RequestMapping("/api/v1/tickets")
public class TicketController {

    /** A ticket as its owner sees it. */
    public record TicketResponse(UUID id, TicketTypeCode ticketType, String name, String conditions,
            TicketState status, int pricePaidCents, Instant purchasedAt, Instant expiresAt) {

        static TicketResponse of(Ticket ticket, Instant now) {
            return new TicketResponse(ticket.id(), ticket.type(), ticket.name(), ticket.conditions(),
                    ticket.stateAt(now), ticket.pricePaidCents(), ticket.purchasedAt(), ticket.expiresAt());
        }
    }

    private final PurchaseService purchases;
    private final TicketRepository tickets;
    private final Clock clock;

    public TicketController(PurchaseService purchases, TicketRepository tickets, Clock clock) {
        this.purchases = purchases;
        this.tickets = tickets;
        this.clock = clock;
    }

    /** Buys one ticket: 201 when it is created, 200 when the request was already confirmed (FR-003 to FR-008). */
    @PostMapping
    @PreAuthorize("hasRole('PASSENGER')")
    public ResponseEntity<TicketResponse> buy(@AuthenticationPrincipal Jwt token,
            @Valid @RequestBody PurchaseRequest request) {
        PurchaseService.Result result = purchases.buy(UUID.fromString(token.getSubject()), request);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK)
                .body(TicketResponse.of(result.ticket(), clock.instant()));
    }

    /** All tickets of the caller, newest first, with their current state (FR-009 to FR-011). */
    @GetMapping
    @PreAuthorize("hasRole('PASSENGER')")
    public List<TicketResponse> own(@AuthenticationPrincipal Jwt token) {
        Instant now = clock.instant();
        return tickets.ofAccount(UUID.fromString(token.getSubject())).stream()
                .map(ticket -> TicketResponse.of(ticket, now))
                .toList();
    }
}
