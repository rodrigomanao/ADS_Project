package metro.ticketing.tickets;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import metro.ticketing.events.EventsConfig;
import metro.ticketing.events.OutboxRepository;
import metro.ticketing.security.ApiException;
import metro.ticketing.security.ErrorCode;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Buys one ticket per request key (006 FR-003 to FR-005, FR-007, FR-008; research P-03). The ticket, its state
 * change and the {@code TicketPurchased} event are written in one transaction; a refused purchase writes nothing.
 * Neither core nor the broker is needed (FR-016, FR-017).
 */
@Service
public class PurchaseService {

    /** The ticket of the request, and whether this call created it. */
    public record Result(Ticket ticket, boolean created) {
    }

    private final TicketTypeRepository types;
    private final TicketRepository tickets;
    private final OutboxRepository outbox;
    private final JsonMapper json;
    private final Clock clock;

    public PurchaseService(TicketTypeRepository types, TicketRepository tickets, OutboxRepository outbox,
            JsonMapper json, Clock clock) {
        this.types = types;
        this.tickets = tickets;
        this.outbox = outbox;
        this.json = json;
        this.clock = clock;
    }

    @Transactional
    public Result buy(UUID accountId, PurchaseRequest request) {
        TicketTypeCode code = TicketTypeCode.find(request.ticketType())
                .orElseThrow(() -> new ApiException(ErrorCode.TICKET_TYPE_NOT_FOUND));
        Optional<Ticket> earlier = earlier(accountId, code, request);
        if (earlier.isPresent()) {
            return new Result(earlier.get(), false);
        }

        TicketType type = types.lockForPurchase(code);
        // While this call waited for the lock, the first request may have been confirmed and then the price or the
        // sale status changed; the ticket is looked for again before they are judged.
        earlier = earlier(accountId, code, request);
        if (earlier.isPresent()) {
            return new Result(earlier.get(), false);
        }
        if (!type.onSale()) {
            throw new ApiException(ErrorCode.TICKET_TYPE_NOT_ON_SALE);
        }
        if (type.priceCents() != request.priceCents()) {
            throw new ApiException(ErrorCode.PRICE_CHANGED);
        }

        // The precision PostgreSQL keeps, so that a repetition answers exactly the same times.
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        Ticket ticket = new Ticket(UUID.randomUUID(), accountId, request.purchaseRequestId(), code, type.name(),
                type.conditions(), type.priceCents(), false, now,
                code.unusedLifetime().map(now::plus).orElse(null));
        if (!tickets.add(ticket)) {
            // A request with the same key was confirmed meanwhile.
            return new Result(earlier(accountId, code, request).orElseThrow(), false);
        }
        announce(ticket);
        return new Result(ticket, true);
    }

    private Optional<Ticket> earlier(UUID accountId, TicketTypeCode code, PurchaseRequest request) {
        Optional<Ticket> ticket = tickets.findByRequest(accountId, request.purchaseRequestId());
        if (ticket.isPresent()
                && (ticket.get().type() != code || ticket.get().pricePaidCents() != request.priceCents())) {
            throw new ApiException(ErrorCode.PURCHASE_REQUEST_REUSED);
        }
        return ticket;
    }

    /** Writes the event of contracts/ticket-purchased.md to the outbox; it carries no account (P-08). */
    private void announce(Ticket ticket) {
        UUID eventId = UUID.randomUUID();
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("ticketId", ticket.id().toString());
        data.put("ticketType", ticket.type().name());
        data.put("pricePaidCents", ticket.pricePaidCents());
        data.put("purchasedAt", ticket.purchasedAt().toString());
        Map<String, Object> envelope = new LinkedHashMap<>();
        envelope.put("eventId", eventId.toString());
        envelope.put("eventType", "TicketPurchased");
        envelope.put("version", 1);
        envelope.put("occurredAt", ticket.purchasedAt().toString());
        envelope.put("producer", "ticketing");
        envelope.put("data", data);
        outbox.add(eventId, EventsConfig.TICKET_PURCHASED, json.writeValueAsString(envelope), ticket.purchasedAt());
    }
}
