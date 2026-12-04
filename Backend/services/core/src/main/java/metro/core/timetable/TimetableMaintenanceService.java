package metro.core.timetable;

import java.text.Normalizer;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import metro.core.events.EventsConfig;
import metro.core.events.OutboxRepository;
import metro.core.orderedstops.DirectionalNetworkRepository;
import metro.core.orderedstops.LineStopsV2Response;
import metro.core.security.ApiError;
import metro.core.security.ApiException;
import metro.core.security.ErrorCode;
import metro.core.timetable.JdbcTimetableMaintenanceRepository.DirectionKey;
import metro.core.timetable.JdbcTimetableMaintenanceRepository.PositionedStopTime;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Staff maintenance of the network and timetables (RF-18, feature 003 US3). Timetable changes follow Q-06: they
 * create a new version that starts on a later service day, and earlier versions are kept.
 *
 * <p>Stop-sequence changes may rewrite the times of existing versions (owner decision of 2026-12-03, O-01).
 *
 * <p>Each version saved is announced by {@code ScheduleChanged}, through the outbox in the same transaction (T023;
 * contracts/schedule-changed.md). Stop-sequence changes are not.
 */
@Service
public class TimetableMaintenanceService {
    private static final ZoneId NETWORK_ZONE = ZoneId.of("Europe/Lisbon");
    private static final int MINUTES_PER_DAY = 24 * 60;
    private static final String NEW_STOP = "\u0000new:";
    private static final java.time.format.DateTimeFormatter MINUTES =
            java.time.format.DateTimeFormatter.ofPattern("HH:mm");

    private final DirectionalNetworkRepository network;
    private final JdbcTimetableMaintenanceRepository repository;
    private final OutboxRepository outbox;
    private final JsonMapper json;
    private final Clock clock;

    public TimetableMaintenanceService(
            DirectionalNetworkRepository network, JdbcTimetableMaintenanceRepository repository,
            OutboxRepository outbox, JsonMapper json) {
        this.network = Objects.requireNonNull(network);
        this.repository = Objects.requireNonNull(repository);
        this.outbox = Objects.requireNonNull(outbox);
        this.json = Objects.requireNonNull(json);
        this.clock = Clock.system(NETWORK_ZONE);
    }

    @Transactional
    public TimetableVersionResponse replaceTimetable(String lineId, String directionId, String rawServiceDayType,
            TimetableUpdateRequest request) {
        ServiceDayType serviceDayType = ServiceDayType.parse(rawServiceDayType);
        repository.lockDirections();
        requireDirection(lineId, directionId);
        LocalDate today = LocalDate.now(clock);
        if (!request.effectiveFrom().isAfter(today)) {
            throw new ApiException(ErrorCode.EFFECTIVE_DATE_NOT_FUTURE);
        }
        if (repository.existsVersionStartingOn(lineId, directionId, serviceDayType, request.effectiveFrom())) {
            throw new ApiException(ErrorCode.TIMETABLE_VERSION_EXISTS);
        }

        String versionId = String.join("-", "staff", lineId, directionId,
                serviceDayType.name().toLowerCase(Locale.ROOT), request.effectiveFrom().toString());
        List<String> sequence = repository.findStopSequence(lineId, directionId);
        List<List<PositionedStopTime>> trips = new ArrayList<>();
        for (TimetableUpdateRequest.Trip trip : request.trips()) {
            trips.add(resolve(versionId + "-trip-" + (trips.size() + 1), trip, sequence));
        }

        try {
            repository.insertVersion(versionId, lineId, directionId, serviceDayType, request.source(),
                    request.effectiveFrom());
        } catch (DuplicateKeyException concurrentSave) {
            throw new ApiException(ErrorCode.TIMETABLE_VERSION_EXISTS);
        }
        for (int index = 0; index < trips.size(); index++) {
            int sequenceNumber = index + 1;
            repository.insertTrip(versionId + "-trip-" + sequenceNumber, versionId, lineId, directionId,
                    sequenceNumber, trips.get(index));
        }
        TimetableVersionResponse saved = new TimetableVersionResponse(
                versionId, lineId, directionId, serviceDayType, request.effectiveFrom());
        announce(saved);
        return saved;
    }

    /** Writes the event of contracts/schedule-changed.md to the outbox; it carries no account and no free text. */
    private void announce(TimetableVersionResponse saved) {
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("timetableVersionId", saved.timetableVersionId());
        data.put("lineId", saved.lineId());
        data.put("directionId", saved.directionId());
        data.put("serviceDayType", saved.serviceDayType().name());
        data.put("effectiveFrom", saved.effectiveFrom().toString());
        data.put("createdAt", now.toString());

        UUID eventId = UUID.randomUUID();
        Map<String, Object> envelope = new LinkedHashMap<>();
        envelope.put("eventId", eventId.toString());
        envelope.put("eventType", "ScheduleChanged");
        envelope.put("version", 1);
        envelope.put("occurredAt", now.toString());
        envelope.put("producer", "core");
        envelope.put("data", data);
        outbox.add(eventId, EventsConfig.SCHEDULE_CHANGED, json.writeValueAsString(envelope), now);
    }

    /**
     * Replaces a direction's stop sequence (decisions of 2026-12-02 and 2026-12-03). An entry with only a name
     * creates a stop; an entry with an identifier and a name also renames that stop. A change of order, or a
     * removal, inside a stretch shared with other directions is applied to them too (D-5, FR-008). Published times
     * follow their stop; the times of a removed stop are deleted, and trips left without times too; typed
     * {@code stopTimes} replace the matching times. If a trip's times would go backwards in any changed direction,
     * nothing is written (FR-010). Everything is written in this one transaction.
     */
    @Transactional
    public StopSequenceChangeResponses.Saved replaceStopSequence(
            String lineId, String directionId, StopSequenceUpdateRequest request) {
        repository.lockDirections();
        Plan plan = plan(lineId, directionId, request);
        if (!plan.failingTrips().isEmpty()) {
            throw new ApiException(ErrorCode.STOP_TIMES_NOT_INCREASING);
        }

        Map<String, String> createdIds = new HashMap<>();
        Set<String> taken = new HashSet<>(plan.namedStops());
        for (Map.Entry<String, String> created : plan.newStops().entrySet()) {
            String stopId = newStopId(created.getValue(), taken);
            repository.createStop(stopId, created.getValue());
            taken.add(stopId);
            createdIds.put(created.getKey(), stopId);
        }
        plan.renames().forEach(repository::renameStop);

        List<StopSequenceChangeResponses.DirectionRef> changed = new ArrayList<>();
        for (DirectionPlan direction : plan.directions()) {
            List<String> stopIds = direction.after().stream().map(id -> createdIds.getOrDefault(id, id)).toList();
            List<PositionedStopTime> stopTimes = direction.stopTimes().stream()
                    .map(time -> createdIds.containsKey(time.stopId())
                            ? new PositionedStopTime(time.tripId(), time.position(), createdIds.get(time.stopId()),
                                    time.localTime(), time.dayOffset())
                            : time)
                    .toList();
            repository.replaceStopSequence(direction.key().lineId(), direction.key().directionId(), stopIds,
                    stopTimes);
            if (direction.propagated()) {
                changed.add(new StopSequenceChangeResponses.DirectionRef(
                        direction.key().lineId(), direction.key().directionId()));
            }
        }
        List<LineStopsV2Response.Stop> stops = network.findStops(lineId, directionId).stream()
                .map(stop -> new LineStopsV2Response.Stop(stop.stopId(), stop.stopName()))
                .toList();
        return new StopSequenceChangeResponses.Saved(lineId, directionId, stops, changed);
    }

    /** What {@link #replaceStopSequence} would do, without writing anything (FR-009, FR-010). */
    @Transactional(readOnly = true)
    public StopSequenceChangeResponses.Preview previewStopSequence(
            String lineId, String directionId, StopSequenceUpdateRequest request) {
        Plan plan = plan(lineId, directionId, request);
        Set<String> known = new HashSet<>();
        plan.directions().forEach(direction -> {
            known.addAll(direction.before());
            known.addAll(direction.after());
        });
        // Placeholders of new stops never reach the database (PostgreSQL refuses their NUL character).
        known.removeAll(plan.newStops().keySet());
        Map<String, String> names = repository.findStopNames(known);
        names.putAll(plan.renames());
        java.util.function.Function<List<String>, List<LineStopsV2Response.Stop>> describe = ids -> ids.stream()
                .map(id -> plan.newStops().containsKey(id)
                        ? new LineStopsV2Response.Stop(null, plan.newStops().get(id))
                        : new LineStopsV2Response.Stop(id, names.get(id)))
                .toList();

        List<StopSequenceChangeResponses.Change> changes = plan.directions().stream()
                .filter(direction -> direction.propagated() || !direction.before().equals(direction.after()))
                .map(direction -> new StopSequenceChangeResponses.Change(direction.key().lineId(),
                        direction.key().directionId(), direction.propagated(), describe.apply(direction.before()),
                        describe.apply(direction.after())))
                .toList();

        Map<String, JdbcTimetableMaintenanceRepository.TripInfo> trips =
                repository.findTrips(plan.failingTrips().keySet());
        List<StopSequenceChangeResponses.TripNeedingTimes> needing = new ArrayList<>();
        plan.failingTrips().forEach((tripId, failing) -> {
            JdbcTimetableMaintenanceRepository.TripInfo info = trips.get(tripId);
            List<TimetableResponse.StopTime> stops = failing.stopTimes().stream()
                    .map(stopTime -> new TimetableResponse.StopTime(
                            plan.newStops().containsKey(stopTime.stopId()) ? null : stopTime.stopId(),
                            plan.newStops().getOrDefault(stopTime.stopId(), names.get(stopTime.stopId())),
                            stopTime.localTime().format(MINUTES), stopTime.dayOffset()))
                    .toList();
            needing.add(new StopSequenceChangeResponses.TripNeedingTimes(failing.key().lineId(),
                    failing.key().directionId(), info.timetableVersionId(), info.serviceDayType(),
                    info.effectiveFrom(), tripId, stops));
        });
        needing.sort(java.util.Comparator
                .comparing(StopSequenceChangeResponses.TripNeedingTimes::lineId)
                .thenComparing(StopSequenceChangeResponses.TripNeedingTimes::directionId)
                .thenComparing(trip -> trip.serviceDayType().ordinal())
                .thenComparing(StopSequenceChangeResponses.TripNeedingTimes::effectiveFrom)
                .thenComparing(trip -> trip.stops().isEmpty() ? "" : trip.stops().get(0).scheduledTime()));
        return new StopSequenceChangeResponses.Preview(changes, needing);
    }

    /** The edited direction and every direction the change reaches, with their times after the change. */
    private Plan plan(String lineId, String directionId, StopSequenceUpdateRequest request) {
        requireDirection(lineId, directionId);
        Set<String> named = new HashSet<>();
        for (StopSequenceUpdateRequest.Entry entry : request.stops()) {
            if (entry.stopId() != null) {
                named.add(entry.stopId());
            }
        }
        if (!repository.findExistingStops(named).containsAll(named)) {
            throw new ApiException(ErrorCode.INVALID_STOP_SEQUENCE);
        }

        // New stops get a placeholder that no stop identifier can have until they are created.
        List<String> after = new ArrayList<>();
        Map<String, String> newStops = new java.util.LinkedHashMap<>();
        Map<String, String> renames = new java.util.LinkedHashMap<>();
        for (StopSequenceUpdateRequest.Entry entry : request.stops()) {
            if (entry.stopId() == null) {
                String placeholder = NEW_STOP + (newStops.size() + 1);
                newStops.put(placeholder, entry.name());
                after.add(placeholder);
            } else {
                if (entry.name() != null) {
                    renames.put(entry.stopId(), entry.name());
                }
                after.add(entry.stopId());
            }
        }

        DirectionKey edited = new DirectionKey(lineId, directionId);
        Map<DirectionKey, List<String>> sequences = repository.findAllSequences();
        List<String> before = sequences.getOrDefault(edited, List.of());
        List<DirectionKey> keys = new ArrayList<>();
        List<List<String>> afters = new ArrayList<>();
        keys.add(edited);
        afters.add(after);
        sequences.forEach((key, sequence) -> {
            if (key.equals(edited)) {
                return;
            }
            List<String> propagated = StopSequencePropagation.propagate(before, after, sequence);
            if (!propagated.equals(sequence)) {
                keys.add(key);
                afters.add(propagated);
            }
        });

        Map<DirectionKey, List<Insertion>> insertions =
                addedStops(request, edited, before, after, sequences, keys, afters);

        Map<String, List<StopSequenceUpdateRequest.TypedStopTime>> typed = new HashMap<>();
        request.stopTimes().forEach(time -> typed.computeIfAbsent(time.tripId(), id -> new ArrayList<>()).add(time));
        Set<StopSequenceUpdateRequest.TypedStopTime> used = new HashSet<>();

        List<DirectionPlan> directions = new ArrayList<>();
        Map<String, FailingTrip> failing = new java.util.LinkedHashMap<>();
        List<String> tooEarly = new ArrayList<>();
        for (int index = 0; index < keys.size(); index++) {
            DirectionKey key = keys.get(index);
            List<String> previous = sequences.getOrDefault(key, List.of());
            Map<Integer, Integer> newPosition = mapPositions(previous, afters.get(index));
            List<PositionedStopTime> remapped = new ArrayList<>();
            for (PositionedStopTime stopTime : repository.findStopTimes(key.lineId(), key.directionId())) {
                Integer position = newPosition.get(stopTime.position());
                if (position == null) {
                    continue;
                }
                PositionedStopTime moved = stopTime.at(position);
                for (StopSequenceUpdateRequest.TypedStopTime time : typed.getOrDefault(stopTime.tripId(), List.of())) {
                    if (time.stopId().equals(stopTime.stopId())) {
                        moved = moved.withTime(time.scheduledTime().withSecond(0).withNano(0), time.dayOffset());
                        used.add(time);
                    }
                }
                remapped.add(moved);
            }
            for (Insertion insertion : insertions.getOrDefault(key, List.of())) {
                int position = afters.get(index).indexOf(insertion.stopId()) + 1;
                insertTimes(remapped, position, afters.get(index).size(), insertion, tooEarly);
            }
            directions.add(new DirectionPlan(key, index > 0, previous, afters.get(index), remapped));
            collectFailingTrips(key, remapped, failing);
        }

        if (!tooEarly.isEmpty()) {
            throw new ApiException(List.of(new ApiError.FieldMessage("stops", tooEarly.size()
                    + " trips would leave the new first stop before the start of their service day; give fewer"
                    + " minutes to the stop after")));
        }

        List<ApiError.FieldMessage> unknown = new ArrayList<>();
        for (int index = 0; index < request.stopTimes().size(); index++) {
            if (!used.contains(request.stopTimes().get(index))) {
                unknown.add(new ApiError.FieldMessage("stopTimes[" + index + "]",
                        "no such trip and stop in the directions this change reaches"));
            }
        }
        if (!unknown.isEmpty()) {
            throw new ApiException(unknown);
        }
        return new Plan(directions, failing, newStops, renames, named);
    }

    /**
     * The stops this change adds (2026-12-03, @hramos08): for each one with minutes, the insertion of its times in
     * the edited direction; for each direction in its {@code alsoIn}, the stop is put between the same two
     * neighbours there (either way round, the minutes swapped when reversed), and that direction joins the change.
     */
    private static Map<DirectionKey, List<Insertion>> addedStops(StopSequenceUpdateRequest request,
            DirectionKey edited, List<String> before, List<String> after, Map<DirectionKey, List<String>> sequences,
            List<DirectionKey> keys, List<List<String>> afters) {
        Map<DirectionKey, List<Insertion>> insertions = new HashMap<>();
        List<ApiError.FieldMessage> invalid = new ArrayList<>();
        Set<String> had = new HashSet<>(before);
        for (int index = 0; index < request.stops().size(); index++) {
            StopSequenceUpdateRequest.Entry entry = request.stops().get(index);
            String field = "stops[" + index + "]";
            String id = after.get(index);
            boolean timed = entry.minutesFromPrevious() != null || entry.minutesToNext() != null;
            if (had.contains(id)) {
                if (timed || !entry.alsoIn().isEmpty()) {
                    invalid.add(new ApiError.FieldMessage(field,
                            "minutes and alsoIn are only for a stop this direction does not have yet"));
                }
                continue;
            }
            String previous = index > 0 ? after.get(index - 1) : null;
            String next = index < after.size() - 1 ? after.get(index + 1) : null;
            Travel travel = null;
            if (timed) {
                boolean complete = (previous == null || entry.minutesFromPrevious() != null)
                        && (next == null || entry.minutesToNext() != null);
                boolean besideAdded = (previous != null && !had.contains(previous))
                        || (next != null && !had.contains(next));
                if (!complete) {
                    invalid.add(new ApiError.FieldMessage(field,
                            "give the minutes from the stop before and to the stop after"));
                } else if (besideAdded) {
                    invalid.add(new ApiError.FieldMessage(field,
                            "a stop with minutes needs saved stops on both sides; add the stops one at a time"));
                } else {
                    travel = new Travel(Objects.requireNonNullElse(entry.minutesFromPrevious(), 0),
                            Objects.requireNonNullElse(entry.minutesToNext(), 0));
                    insertions.computeIfAbsent(edited, key -> new ArrayList<>()).add(new Insertion(id, travel));
                }
            }
            for (StopSequenceUpdateRequest.DirectionRef ref : entry.alsoIn()) {
                DirectionKey key = new DirectionKey(ref.lineId(), ref.directionId());
                String alsoField = field + ".alsoIn";
                if (previous == null || next == null || key.equals(edited) || !sequences.containsKey(key)) {
                    invalid.add(new ApiError.FieldMessage(alsoField, ref.lineId() + " " + ref.directionId()
                            + " is not another direction between this stop's two neighbours"));
                    continue;
                }
                int at = keys.indexOf(key);
                List<String> list = at >= 0 ? afters.get(at) : sequences.get(key);
                if (list.contains(id)) {
                    continue;
                }
                int forward = adjacent(list, previous, next);
                int backward = adjacent(list, next, previous);
                if (forward < 0 && backward < 0) {
                    invalid.add(new ApiError.FieldMessage(alsoField, ref.lineId() + " " + ref.directionId()
                            + " does not run straight between this stop's two neighbours"));
                    continue;
                }
                boolean reverse = forward < 0;
                List<String> changed = new ArrayList<>(list);
                changed.add((reverse ? backward : forward) + 1, id);
                if (at >= 0) {
                    afters.set(at, changed);
                } else {
                    keys.add(key);
                    afters.add(changed);
                }
                if (travel != null) {
                    insertions.computeIfAbsent(key, any -> new ArrayList<>()).add(new Insertion(id,
                            reverse ? new Travel(travel.toNext(), travel.toNew()) : travel));
                }
            }
        }
        if (!invalid.isEmpty()) {
            throw new ApiException(invalid);
        }
        return insertions;
    }

    /** Index of {@code from} when {@code to} comes right after it; -1 otherwise. */
    private static int adjacent(List<String> sequence, String from, String to) {
        for (int index = 0; index + 1 < sequence.size(); index++) {
            if (sequence.get(index).equals(from) && sequence.get(index + 1).equals(to)) {
                return index;
            }
        }
        return -1;
    }

    /**
     * Gives the stop at {@code position} (1-based, of {@code length}) a time in every trip that runs there
     * (2026-12-03, @hramos08). Between two stops: {@code toNew} after the stop before, and the later stops move by
     * {@code toNew + toNext} minus the minutes the trip took between the two. First: {@code toNext} before a trip's
     * first stop when that is the stop after; a trip that would start before the service day is added to
     * {@code tooEarly}. Last: {@code toNew} after a trip's last stop when that is the stop before.
     */
    private static void insertTimes(List<PositionedStopTime> stopTimes, int position, int length,
            Insertion insertion, List<String> tooEarly) {
        Map<String, List<PositionedStopTime>> byTrip = new java.util.LinkedHashMap<>();
        stopTimes.forEach(stopTime -> byTrip.computeIfAbsent(stopTime.tripId(), id -> new ArrayList<>()).add(stopTime));
        List<PositionedStopTime> result = new ArrayList<>();
        Travel travel = insertion.travel();
        byTrip.forEach((tripId, times) -> {
            times.sort(java.util.Comparator.comparingInt(PositionedStopTime::position));
            PositionedStopTime first = times.get(0);
            PositionedStopTime last = times.get(times.size() - 1);
            if (position == 1 && length > 1) {
                if (first.position() == 2) {
                    int minute = minuteOf(first) - travel.toNext();
                    if (minute < 0) {
                        tooEarly.add(tripId);
                    } else {
                        result.add(at(tripId, position, insertion.stopId(), minute));
                    }
                }
                result.addAll(times);
                return;
            }
            if (position == length) {
                result.addAll(times);
                if (last.position() == length - 1) {
                    result.add(at(tripId, position, insertion.stopId(), minuteOf(last) + travel.toNew()));
                }
                return;
            }
            PositionedStopTime stopBefore = null;
            PositionedStopTime stopAfter = null;
            for (PositionedStopTime time : times) {
                if (time.position() == position - 1) {
                    stopBefore = time;
                } else if (time.position() == position + 1) {
                    stopAfter = time;
                }
            }
            if (stopBefore == null || stopAfter == null) {
                result.addAll(times);
                return;
            }
            int from = minuteOf(stopBefore);
            int shift = travel.toNew() + travel.toNext() - (minuteOf(stopAfter) - from);
            for (PositionedStopTime time : times) {
                result.add(time.position() > position ? at(tripId, time.position(), time.stopId(),
                        minuteOf(time) + shift) : time);
            }
            result.add(at(tripId, position, insertion.stopId(), from + travel.toNew()));
        });
        stopTimes.clear();
        stopTimes.addAll(result);
    }

    private static int minuteOf(PositionedStopTime time) {
        return time.dayOffset() * MINUTES_PER_DAY + time.localTime().getHour() * 60 + time.localTime().getMinute();
    }

    private static PositionedStopTime at(String tripId, int position, String stopId, int minute) {
        int inDay = minute % MINUTES_PER_DAY;
        return new PositionedStopTime(tripId, position, stopId, java.time.LocalTime.of(inDay / 60, inDay % 60),
                minute / MINUTES_PER_DAY);
    }

    /** Minutes from the stop before to a new stop, and from it to the stop after. */
    private record Travel(int toNew, int toNext) {
    }

    /** A stop added to a direction, and the minutes that give it its times. */
    private record Insertion(String stopId, Travel travel) {
    }

    /** Trips whose times go backwards along the new order, compared to the minute as staff see them. */
    private static void collectFailingTrips(
            DirectionKey key, List<PositionedStopTime> stopTimes, Map<String, FailingTrip> failing) {
        Map<String, List<PositionedStopTime>> byTrip = new java.util.LinkedHashMap<>();
        stopTimes.forEach(stopTime -> byTrip.computeIfAbsent(stopTime.tripId(), id -> new ArrayList<>()).add(stopTime));
        byTrip.forEach((tripId, times) -> {
            times.sort(java.util.Comparator.comparingInt(PositionedStopTime::position));
            int last = -1;
            for (PositionedStopTime time : times) {
                int minute = time.dayOffset() * MINUTES_PER_DAY + time.localTime().getHour() * 60
                        + time.localTime().getMinute();
                if (minute < last) {
                    failing.put(tripId, new FailingTrip(key, times));
                    return;
                }
                last = minute;
            }
        });
    }

    private record DirectionPlan(DirectionKey key, boolean propagated, List<String> before, List<String> after,
            List<PositionedStopTime> stopTimes) {
    }

    private record FailingTrip(DirectionKey key, List<PositionedStopTime> stopTimes) {
    }

    private record Plan(List<DirectionPlan> directions, Map<String, FailingTrip> failingTrips,
            Map<String, String> newStops, Map<String, String> renames, Set<String> namedStops) {
    }

    /**
     * Old position to new position of each stop that stays. A stop listed twice is paired in order of appearance;
     * a stop that is no longer listed has no new position.
     */
    private static Map<Integer, Integer> mapPositions(List<String> previous, List<String> stopIds) {
        Map<String, List<Integer>> newIndexes = new HashMap<>();
        for (int index = 0; index < stopIds.size(); index++) {
            newIndexes.computeIfAbsent(stopIds.get(index), key -> new ArrayList<>()).add(index + 1);
        }
        Map<String, Integer> seen = new HashMap<>();
        Map<Integer, Integer> mapping = new HashMap<>();
        for (int position = 1; position <= previous.size(); position++) {
            String stopId = previous.get(position - 1);
            int occurrence = seen.merge(stopId, 1, Integer::sum) - 1;
            List<Integer> candidates = newIndexes.getOrDefault(stopId, List.of());
            if (occurrence < candidates.size()) {
                mapping.put(position, candidates.get(occurrence));
            }
        }
        return mapping;
    }

    /** "stop-" and the name in lower case without accents, made unique with a number when needed. */
    private String newStopId(String name, Set<String> taken) {
        String slug = Normalizer.normalize(name, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("(^-|-$)", "");
        String base = "stop-" + (slug.isEmpty() ? "new" : slug);
        String candidate = base;
        for (int suffix = 2; taken.contains(candidate)
                || !repository.findExistingStops(Set.of(candidate)).isEmpty(); suffix++) {
            candidate = base + "-" + suffix;
        }
        return candidate;
    }

    private void requireDirection(String lineId, String directionId) {
        if (!network.existsLine(lineId)) {
            throw new ApiException(ErrorCode.LINE_NOT_FOUND);
        }
        if (!network.existsDirection(lineId, directionId)) {
            throw new ApiException(ErrorCode.DIRECTION_NOT_FOUND);
        }
    }

    /**
     * Maps each stop time to the next matching position of the direction's sequence, so stops must appear in
     * travel order (a trip may skip stops), and checks that time never goes backwards.
     */
    private static List<PositionedStopTime> resolve(
            String tripId, TimetableUpdateRequest.Trip trip, List<String> sequence) {
        List<PositionedStopTime> resolved = new ArrayList<>();
        int lastIndex = -1;
        int lastMinute = -1;
        for (TimetableUpdateRequest.StopTime stopTime : trip.stops()) {
            int index = indexAfter(sequence, stopTime.stopId(), lastIndex);
            int minute = stopTime.dayOffset() * MINUTES_PER_DAY
                    + stopTime.scheduledTime().getHour() * 60 + stopTime.scheduledTime().getMinute();
            if (index < 0 || minute < lastMinute) {
                throw new ApiException(ErrorCode.INVALID_TIMETABLE);
            }
            resolved.add(new PositionedStopTime(tripId, index + 1, stopTime.stopId(),
                    stopTime.scheduledTime().withSecond(0).withNano(0), stopTime.dayOffset()));
            lastIndex = index;
            lastMinute = minute;
        }
        return resolved;
    }

    private static int indexAfter(List<String> sequence, String stopId, int after) {
        for (int index = after + 1; index < sequence.size(); index++) {
            if (sequence.get(index).equals(stopId)) {
                return index;
            }
        }
        return -1;
    }
}
