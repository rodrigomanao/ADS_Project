package metro.core.disruptions;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import metro.core.account.AccountRepository;
import metro.core.disruptions.ServiceDayTrips.Call;
import metro.core.disruptions.ServiceDayTrips.Trip;
import metro.core.events.EventsConfig;
import metro.core.events.OutboxRepository;
import metro.core.security.ApiError;
import metro.core.security.ApiException;
import metro.core.security.ErrorCode;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

/**
 * Records, closes and lists disruptions (FR-001 to FR-009, FR-021). The disruption, its stops and the
 * {@code DisruptionCreated} event are written in one transaction; a refusal writes nothing. The broker is not
 * needed (FR-018).
 */
@Service
class DisruptionService {

    /** The disruption of the request, and whether this call recorded it. */
    record Result(Disruption disruption, boolean created) {
    }

    /** What the period and the event need from the network. */
    private record Target(String lineId, String directionId, Instant start, Instant end) {
    }

    private final DisruptionRepository disruptions;
    private final ServiceDayTrips trips;
    private final AccountRepository accounts;
    private final OutboxRepository outbox;
    private final TransactionTemplate transaction;
    private final JsonMapper json;
    private final Clock clock;

    DisruptionService(DisruptionRepository disruptions, ServiceDayTrips trips, AccountRepository accounts,
            OutboxRepository outbox, PlatformTransactionManager transactionManager, JsonMapper json, Clock clock) {
        this.disruptions = disruptions;
        this.trips = trips;
        this.accounts = accounts;
        this.outbox = outbox;
        this.transaction = new TransactionTemplate(transactionManager);
        this.json = json;
        this.clock = clock;
    }

    Result create(UUID accountId, NewDisruption received) {
        requireAccount(accountId);
        NewDisruption request = received.normalised();
        request.check();
        return transaction.execute(status -> record(accountId, request));
    }

    /** Safe to repeat and to run at once: the database keeps the first closure (P-06). */
    Disruption close(UUID accountId, UUID disruptionId) {
        requireAccount(accountId);
        return transaction.execute(status -> {
            boolean closed = disruptions.close(disruptionId, accountId, now());
            Disruption disruption = disruptions.find(disruptionId)
                    .orElseThrow(() -> new ApiException(ErrorCode.DISRUPTION_NOT_FOUND));
            if (!closed && disruption.closedAt() == null) {
                throw new ApiException(ErrorCode.DISRUPTION_ENDED);
            }
            return disruption;
        });
    }

    /** All, in any state, newest first. */
    List<Disruption> list() {
        return disruptions.all();
    }

    /** Those of the Lisbon service days of the period, in any state, newest first (011 FR-006). */
    List<Disruption> list(Period period) {
        return disruptions.inPeriod(NetworkTime.scheduled(period.from(), 0, LocalTime.MIDNIGHT),
                NetworkTime.scheduled(period.to(), 1, LocalTime.MIDNIGHT));
    }

    /** What the open disruptions change on a service date; empty for a date other than today and yesterday. */
    Optional<DisruptionEffects.Answer> effects(LocalDate date) {
        Instant now = now();
        LocalDate today = NetworkTime.dateOf(now);
        if (!date.equals(today) && !date.equals(today.minusDays(1))) {
            return Optional.empty();
        }
        List<Disruption> open = disruptions.openAfter(NetworkTime.scheduled(date, 0, LocalTime.MIDNIGHT));
        List<Trip> running = open.isEmpty() ? List.of() : trips.on(date);
        return Optional.of(DisruptionEffects.of(date, running, open, now, date.equals(today)));
    }

    Instant now() {
        // The precision PostgreSQL keeps, so that a repetition answers exactly the same times.
        return clock.instant().truncatedTo(ChronoUnit.MICROS);
    }

    private Result record(UUID accountId, NewDisruption request) {
        // A concurrent request with the same key waits here until the first one commits or rolls back (P-05).
        if (!disruptions.claim(accountId, request.requestId())) {
            Disruption first = disruptions.findByRequest(accountId, request.requestId()).orElseThrow();
            if (!request.sameContentAs(first)) {
                throw new ApiException(ErrorCode.DISRUPTION_REQUEST_REUSED);
            }
            return new Result(first, false);
        }
        // Only now: a repetition is never judged by the time or the network, and a refusal rolls the claim back.
        Instant now = now();
        Target target = target(request, now);
        UUID id = UUID.randomUUID();
        disruptions.insert(id, request, target.lineId(), target.start(), target.end(), accountId, now);
        disruptions.setRequest(accountId, request.requestId(), id);
        Disruption recorded = disruptions.find(id).orElseThrow();
        announce(recorded, target.directionId());
        return new Result(recorded, true);
    }

    /** The checks that depend on the time or the network (P-05, step 4). */
    private Target target(NewDisruption request, Instant now) {
        if (request.scope() == DisruptionScope.TRIP) {
            return tripTarget(request, now);
        }
        if (request.scope() == DisruptionScope.LINE && !disruptions.lineExists(request.lineId())) {
            throw refusal("lineId", "does not exist");
        }
        if (request.scope() == DisruptionScope.STOP && !disruptions.stopExists(request.stopId())) {
            throw refusal("stopId", "does not exist");
        }
        if (!request.affectedStopIds().isEmpty()
                && !disruptions.stopsOfLine(request.lineId()).containsAll(request.affectedStopIds())) {
            throw refusal("affectedStopIds", "must be stops of the line");
        }
        Instant end = request.end().orElseThrow();
        if (!end.isAfter(now)) {
            throw refusal("periodEnd", "must be in the future");
        }
        return new Target(request.lineId(), null, request.start().orElseThrow(), end);
    }

    private Target tripTarget(NewDisruption request, Instant now) {
        Optional<Trip> found = trips.find(request.serviceDate(), request.tripId());
        if (found.isEmpty()) {
            throw disruptions.tripExists(request.tripId())
                    ? refusal("serviceDate", "is a day on which this trip does not run")
                    : refusal("tripId", "does not exist");
        }
        Trip trip = found.get();
        Set<String> stops = trip.calls().stream().map(Call::stopId).collect(Collectors.toSet());
        if (!stops.containsAll(request.affectedStopIds())) {
            throw refusal("affectedStopIds", "must be stops of the trip");
        }
        // A-09: the first scheduled time, and just after the last one.
        Instant end = trip.calls().getLast().scheduled().plus(1, ChronoUnit.MINUTES);
        if (!end.isAfter(now)) {
            throw refusal("serviceDate", "is a day on which this trip has already finished");
        }
        return new Target(trip.lineId(), trip.directionId(), trip.calls().getFirst().scheduled(), end);
    }

    /** Writes the event of contracts/disruption-created.md to the outbox; it carries no account (P-08). */
    private void announce(Disruption disruption, String directionId) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("disruptionId", disruption.id().toString());
        data.put("type", disruption.type().name());
        data.put("scope", disruption.scope().name());
        data.put("lineId", disruption.lineId());
        data.put("directionId", directionId);
        data.put("tripId", disruption.tripId());
        data.put("serviceDate", disruption.serviceDate() == null ? null : disruption.serviceDate().toString());
        data.put("stopIds", stopsOf(disruption));
        data.put("periodStart", disruption.periodStart().toString());
        data.put("periodEnd", disruption.periodEnd().toString());
        data.put("delayMinutes", disruption.delayMinutes());
        data.put("notice", disruption.notice());
        data.put("createdAt", disruption.createdAt().toString());
        data.values().removeIf(value -> value == null);

        UUID eventId = UUID.randomUUID();
        Map<String, Object> envelope = new LinkedHashMap<>();
        envelope.put("eventId", eventId.toString());
        envelope.put("eventType", "DisruptionCreated");
        envelope.put("version", 1);
        envelope.put("occurredAt", disruption.createdAt().toString());
        envelope.put("producer", "core");
        envelope.put("data", data);
        outbox.add(eventId, EventsConfig.DISRUPTION_CREATED, json.writeValueAsString(envelope),
                disruption.createdAt());
    }

    private static List<String> stopsOf(Disruption disruption) {
        if (disruption.stopId() != null) {
            return List.of(disruption.stopId());
        }
        return disruption.affectedStopIds().isEmpty() ? null : disruption.affectedStopIds();
    }

    /** A token for an account that does not exist is treated as not signed in, as in 005 (P-12). */
    private void requireAccount(UUID accountId) {
        if (accounts.findById(accountId).isEmpty()) {
            throw new ApiException(ErrorCode.UNAUTHENTICATED);
        }
    }

    private static ApiException refusal(String field, String message) {
        return new ApiException(List.of(new ApiError.FieldMessage(field, message)));
    }
}
