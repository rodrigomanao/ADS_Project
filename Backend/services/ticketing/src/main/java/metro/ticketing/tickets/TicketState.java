package metro.ticketing.tickets;

/** The state of a ticket as it is shown (Q-01). EXPIRED is computed, never stored (P-06). */
public enum TicketState {
    ACTIVE, USED, EXPIRED
}
