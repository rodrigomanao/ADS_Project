package metro.ticketing.tickets;

import java.time.Instant;
import java.util.UUID;

/**
 * A ticket bought by a passenger (006 data-model.md). Name, conditions and price are those of the purchase (C-02).
 *
 * @param used whether the stored status is USED (written by feature 007)
 * @param expiresAt when an unused ticket stops being valid; {@code null} when it has no expiry yet
 */
public record Ticket(UUID id, UUID accountId, UUID purchaseRequestId, TicketTypeCode type, String name,
        String conditions, int pricePaidCents, boolean used, Instant purchasedAt, Instant expiresAt) {

    /** ACTIVE until used up or expired; at the expiry time it is already expired (FR-011, P-06). */
    public TicketState stateAt(Instant now) {
        if (used) {
            return TicketState.USED;
        }
        return expiresAt != null && !now.isBefore(expiresAt) ? TicketState.EXPIRED : TicketState.ACTIVE;
    }
}
