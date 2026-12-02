package metro.ticketing.tickets;

import java.time.Instant;

/** A ticket type as staff keep it (006 data-model.md). */
public record TicketType(TicketTypeCode code, String name, int priceCents, String conditions, boolean onSale,
        int version, Instant updatedAt) {
}
