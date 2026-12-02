package metro.core.timetable;

import java.text.Normalizer;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import metro.core.orderedstops.DirectionalNetworkRepository;
import metro.core.orderedstops.StopOnDirection;
import metro.core.security.ApiException;
import metro.core.security.ErrorCode;
import metro.core.timetable.JdbcTimetableMaintenanceRepository.PositionedStopTime;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Staff maintenance of the network and timetables (RF-18, feature 003 US3). Timetable changes follow Q-06: they
 * create a new version that starts on a later service day, and earlier versions are kept.
 *
 * <p>Publishing {@code ScheduleChanged} (T023) waits for the U4 event contract and is not done here yet.
 */
@Service
public class TimetableMaintenanceService {
    private static final ZoneId NETWORK_ZONE = ZoneId.of("Europe/Lisbon");
    private static final int MINUTES_PER_DAY = 24 * 60;

    private final DirectionalNetworkRepository network;
    private final JdbcTimetableMaintenanceRepository repository;
    private final Clock clock;

    public TimetableMaintenanceService(
            DirectionalNetworkRepository network, JdbcTimetableMaintenanceRepository repository) {
        this.network = Objects.requireNonNull(network);
        this.repository = Objects.requireNonNull(repository);
        this.clock = Clock.system(NETWORK_ZONE);
    }

    @Transactional
    public TimetableVersionResponse replaceTimetable(String lineId, String directionId, String rawServiceDayType,
            TimetableUpdateRequest request) {
        ServiceDayType serviceDayType = ServiceDayType.parse(rawServiceDayType);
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
        return new TimetableVersionResponse(versionId, lineId, directionId, serviceDayType, request.effectiveFrom());
    }

    /**
     * Replaces a direction's stop sequence (decision of 2026-12-02: staff may change it freely). An entry with only
     * a name creates a stop; an entry with an identifier and a name also renames that stop. Published times follow
     * their stop to its new position; the times of a removed stop are deleted, and trips left without times too.
     */
    @Transactional
    public List<StopOnDirection> replaceStopSequence(
            String lineId, String directionId, List<StopSequenceUpdateRequest.Entry> entries) {
        requireDirection(lineId, directionId);
        Set<String> named = new HashSet<>();
        for (StopSequenceUpdateRequest.Entry entry : entries) {
            if (entry.stopId() != null) {
                named.add(entry.stopId());
            }
        }
        if (!repository.findExistingStops(named).containsAll(named)) {
            throw new ApiException(ErrorCode.INVALID_STOP_SEQUENCE);
        }

        List<String> stopIds = new ArrayList<>();
        Set<String> taken = new HashSet<>(named);
        for (StopSequenceUpdateRequest.Entry entry : entries) {
            if (entry.stopId() == null) {
                String stopId = newStopId(entry.name(), taken);
                repository.createStop(stopId, entry.name());
                taken.add(stopId);
                stopIds.add(stopId);
            } else {
                if (entry.name() != null) {
                    repository.renameStop(entry.stopId(), entry.name());
                }
                stopIds.add(entry.stopId());
            }
        }

        List<String> previous = repository.findStopSequence(lineId, directionId);
        Map<Integer, Integer> newPosition = mapPositions(previous, stopIds);
        List<PositionedStopTime> remapped = repository.findStopTimes(lineId, directionId).stream()
                .filter(stopTime -> newPosition.containsKey(stopTime.position()))
                .map(stopTime -> stopTime.at(newPosition.get(stopTime.position())))
                .toList();
        repository.replaceStopSequence(lineId, directionId, stopIds, remapped);
        return network.findStops(lineId, directionId);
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
