package metro.ticketing.history;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import metro.ticketing.tickets.Ticket;
import metro.ticketing.tickets.TicketRepository.StateChange;
import metro.ticketing.tickets.TicketState;
import metro.ticketing.tickets.TicketTypeCode;

/**
 * A ticket with every change of its state, oldest first (011 FR-005, FR-010). {@code EXPIRED} is not stored (006): it
 * is added at the expiry time, marked {@code derived}, once that time has passed on a ticket that was not used
 * (research H-06).
 */
public record TicketHistory(UUID id, TicketTypeCode ticketType, String name, int pricePaidCents, Instant purchasedAt,
        Instant expiresAt, TicketState status, List<Change> stateChanges) {

    /** One change of state. */
    public record Change(TicketState status, Instant at, boolean derived) {
    }

    public static TicketHistory of(Ticket ticket, List<StateChange> stored, Instant now) {
        return new TicketHistory(ticket.id(), ticket.type(), ticket.name(), ticket.pricePaidCents(),
                ticket.purchasedAt(), ticket.expiresAt(), ticket.stateAt(now), changes(ticket, stored, now));
    }

    public static List<Change> changes(Ticket ticket, List<StateChange> stored, Instant now) {
        List<Change> changes = new ArrayList<>();
        for (StateChange change : stored) {
            changes.add(new Change(TicketState.valueOf(change.status()), change.at(), false));
        }
        if (ticket.stateAt(now) == TicketState.EXPIRED) {
            changes.add(new Change(TicketState.EXPIRED, ticket.expiresAt(), true));
        }
        return List.copyOf(changes);
    }
}
