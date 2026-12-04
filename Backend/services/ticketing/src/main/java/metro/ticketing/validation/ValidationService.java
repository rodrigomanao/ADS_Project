package metro.ticketing.validation;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import metro.ticketing.events.EventsConfig;
import metro.ticketing.events.OutboxRepository;
import metro.ticketing.occupancy.TripCatalogue;
import metro.ticketing.security.ApiException;
import metro.ticketing.security.ErrorCode;
import metro.ticketing.tickets.Ticket;
import metro.ticketing.tickets.TicketRepository;
import metro.ticketing.tickets.TicketState;
import metro.ticketing.tickets.TicketTypeCode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

/**
 * Decides validation attempts (007 FR-001 to FR-010; research V-04). The checks run in the order of FR-002: the
 * ticket of the caller, then the trip and stop in core's timetables (asked outside any transaction, so no row stays
 * locked while core answers), then, with the ticket row locked, its state and the same-trip rule. An accepted attempt,
 * the change of its ticket and its {@code TicketValidated} event are written in one transaction; a refused attempt is
 * recorded alone. The same request identifier always gets its first decision back (FR-005).
 */
@Service
public class ValidationService {

    /** The 24 hours of a pass (Q-01). */
    static final Duration PASS_VALIDITY = Duration.ofHours(24);

    /**
     * The decision on a request, whether this call made it, and the ticket's expiry after it (a pass's 24 hours).
     */
    public record Outcome(Attempt attempt, boolean created, Instant ticketExpiresAt) {
    }

    private static final Logger LOG = LoggerFactory.getLogger(ValidationService.class);

    private final TicketRepository tickets;
    private final ValidationRepository attempts;
    private final ServiceDayResolver days;
    private final OutboxRepository outbox;
    private final JsonMapper json;
    private final Clock clock;
    private final TransactionTemplate transaction;

    public ValidationService(TicketRepository tickets, ValidationRepository attempts, ServiceDayResolver days,
            OutboxRepository outbox, JsonMapper json, Clock clock, PlatformTransactionManager transactions) {
        this.tickets = tickets;
        this.attempts = attempts;
        this.days = days;
        this.outbox = outbox;
        this.json = json;
        this.clock = clock;
        this.transaction = new TransactionTemplate(transactions);
    }

    public Outcome validate(UUID accountId, ValidationRequest request) {
        Optional<Outcome> earlier = earlier(accountId, request);
        if (earlier.isPresent()) {
            return earlier.get();
        }
        Instant now = now();
        LocalDate today = LocalDate.ofInstant(now, ServiceDayResolver.NETWORK);

        Optional<Ticket> owned = tickets.findOwned(request.ticketId(), accountId);
        if (owned.isEmpty()) {
            return refuse(accountId, request, null, today, Reason.TICKET_NOT_FOUND, now);
        }
        TicketTypeCode type = owned.get().type();

        ServiceDayResolver.Resolved resolved;
        try {
            resolved = days.resolve(request.lineId(), request.directionId(), request.tripId(), now);
        } catch (TripCatalogue.CoreUnavailableException e) {
            return refuse(accountId, request, type, today, Reason.TRIP_CHECK_UNAVAILABLE, now);
        }
        if (resolved.trip().isEmpty()) {
            return refuse(accountId, request, type, resolved.serviceDate(), Reason.TRIP_NOT_SCHEDULED, now);
        }
        if (!resolved.trip().get().serves(request.stopId())) {
            return refuse(accountId, request, type, resolved.serviceDate(), Reason.STOP_NOT_ON_TRIP, now);
        }
        return transaction.execute(status -> decide(accountId, request, resolved.serviceDate()));
    }

    /** Judges the ticket under its row lock; writes the decision, the ticket change and the event (FR-006, FR-007). */
    private Outcome decide(UUID accountId, ValidationRequest request, LocalDate serviceDate) {
        // While this call waited for the lock, the same request may have been decided.
        Optional<Outcome> earlier = earlier(accountId, request);
        if (earlier.isPresent()) {
            return earlier.get();
        }
        Ticket ticket = tickets.lock(request.ticketId()).orElseThrow();
        Instant now = now();
        TicketState state = ticket.stateAt(now);
        Reason reason;
        if (state == TicketState.USED) {
            reason = Reason.TICKET_USED;
        } else if (state == TicketState.EXPIRED) {
            reason = Reason.TICKET_EXPIRED;
        } else if (attempts.acceptedOnTrip(ticket.id(), request.tripId(), serviceDate)) {
            reason = Reason.ALREADY_VALIDATED_ON_TRIP;
        } else {
            reason = null;
        }
        Attempt attempt = attempt(accountId, request, ticket.type(), serviceDate, reason, now);
        if (!attempts.add(attempt)) {
            return earlier(accountId, request).orElseThrow();
        }
        Instant expiresAt = ticket.expiresAt();
        if (attempt.accepted()) {
            if (ticket.type() == TicketTypeCode.SINGLE) {
                tickets.markUsed(ticket.id(), now);
            } else if (expiresAt == null) {
                expiresAt = now.plus(PASS_VALIDITY);
                tickets.startPass(ticket.id(), expiresAt);
            }
            announce(attempt);
        }
        log(attempt);
        return new Outcome(attempt, true, ticket.type() == TicketTypeCode.PASS_24H ? expiresAt : null);
    }

    private Outcome refuse(UUID accountId, ValidationRequest request, TicketTypeCode type, LocalDate serviceDate,
            Reason reason, Instant now) {
        Attempt attempt = attempt(accountId, request, type, serviceDate, reason, now);
        if (!attempts.add(attempt)) {
            return earlier(accountId, request).orElseThrow();
        }
        log(attempt);
        return new Outcome(attempt, true, passExpiry(attempt));
    }

    /** The first decision of a repeated request; a request identifier reused for something else is refused (FR-005). */
    private Optional<Outcome> earlier(UUID accountId, ValidationRequest request) {
        Optional<Attempt> attempt = attempts.findByRequest(accountId, request.validationRequestId());
        if (attempt.isPresent() && !attempt.get().sameAs(request)) {
            throw new ApiException(ErrorCode.VALIDATION_REQUEST_REUSED);
        }
        return attempt.map(found -> new Outcome(found, false, passExpiry(found)));
    }

    private Instant passExpiry(Attempt attempt) {
        if (attempt.ticketType() != TicketTypeCode.PASS_24H) {
            return null;
        }
        return tickets.findOwned(attempt.ticketId(), attempt.accountId()).map(Ticket::expiresAt).orElse(null);
    }

    private static Attempt attempt(UUID accountId, ValidationRequest request, TicketTypeCode type,
            LocalDate serviceDate, Reason reason, Instant now) {
        return new Attempt(UUID.randomUUID(), accountId, request.validationRequestId(), request.ticketId(), type,
                request.lineId(), request.directionId(), request.tripId(), request.stopId(), serviceDate,
                reason == null ? ValidationResult.ACCEPTED : ValidationResult.REFUSED, reason, now);
    }

    /** Writes the event of contracts/ticket-validated.md to the outbox; it carries no account (FR-010). */
    private void announce(Attempt attempt) {
        UUID eventId = UUID.randomUUID();
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("validationId", attempt.id().toString());
        data.put("validationRequestId", attempt.validationRequestId().toString());
        data.put("ticketId", attempt.ticketId().toString());
        data.put("ticketType", attempt.ticketType().name());
        data.put("tripId", attempt.tripId());
        data.put("serviceDate", attempt.serviceDate().toString());
        data.put("lineId", attempt.lineId());
        data.put("directionId", attempt.directionId());
        data.put("stopId", attempt.stopId());
        data.put("validatedAt", attempt.decidedAt().toString());
        Map<String, Object> envelope = new LinkedHashMap<>();
        envelope.put("eventId", eventId.toString());
        envelope.put("eventType", "TicketValidated");
        envelope.put("version", 1);
        envelope.put("occurredAt", attempt.decidedAt().toString());
        envelope.put("producer", "ticketing");
        envelope.put("data", data);
        outbox.add(eventId, EventsConfig.TICKET_VALIDATED, json.writeValueAsString(envelope), attempt.decidedAt());
    }

    /** One line per decision, without the account (research V-12). */
    private static void log(Attempt attempt) {
        LOG.info("Validation attempt {} {}{} (ticket {}, trip {}, service day {})", attempt.validationRequestId(),
                attempt.result(), attempt.reason() == null ? "" : " " + attempt.reason(), attempt.ticketId(),
                attempt.tripId(), attempt.serviceDate());
    }

    /** The precision PostgreSQL keeps, so that a repetition answers exactly the same time. */
    private Instant now() {
        return clock.instant().truncatedTo(ChronoUnit.MICROS);
    }
}
