package metro.ticketing.occupancy;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import metro.ticketing.security.ApiException;
import metro.ticketing.security.ErrorCode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Occupancy REST API (008 contracts/occupancy-api.md). */
@RestController
@RequestMapping("/api/v1/occupancy")
public class OccupancyController {

    static final int MAX_TRIPS = 50;

    /** Answer of {@code trips}: counts for staff. */
    public record TripsResponse(LocalDate serviceDate, String lineId, String directionId, int capacity,
            List<TripOccupancy> trips) {
    }

    public record TripOccupancy(String tripId, int boardings, int capacity, OccupancyLevel level, Instant updatedAt) {
    }

    /** Answer of {@code levels}: levels only, never numbers (FR-010, SC-005). */
    public record LevelsResponse(LocalDate serviceDate, List<TripLevel> levels) {
    }

    public record TripLevel(String tripId, OccupancyLevel level) {
    }

    private final OccupancyRepository occupancy;
    private final int capacity;

    public OccupancyController(OccupancyRepository occupancy, @Value("${metro.occupancy.capacity:80}") int capacity) {
        this.occupancy = occupancy;
        this.capacity = capacity;
    }

    /** Boardings of the trips of a line and direction on a service day; staff only (FR-007, FR-010). */
    @GetMapping("/trips")
    @PreAuthorize("hasRole('STAFF')")
    public TripsResponse trips(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate serviceDate,
            @RequestParam String lineId, @RequestParam String directionId) {
        if (lineId.isBlank() || directionId.isBlank()) {
            throw new ApiException(ErrorCode.INVALID_PARAMETER);
        }
        List<TripOccupancy> trips = occupancy.trips(serviceDate, lineId, directionId).stream()
                .map(count -> new TripOccupancy(count.tripId(), count.boardings(), count.capacity(),
                        OccupancyLevel.of(count.boardings(), count.capacity()), count.updatedAt()))
                .toList();
        return new TripsResponse(serviceDate, lineId, directionId, capacity, trips);
    }

    /** The level of each requested trip; public; a trip without boardings is LOW (FR-011). */
    @GetMapping("/levels")
    public LevelsResponse levels(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate serviceDate,
            @RequestParam List<String> tripId) {
        List<String> ids = tripId.stream().filter(id -> !id.isBlank()).distinct().toList();
        if (ids.isEmpty() || ids.size() > MAX_TRIPS) {
            throw new ApiException(ErrorCode.INVALID_PARAMETER);
        }
        Map<String, OccupancyRepository.TripCount> counted = occupancy.tripsById(serviceDate, ids).stream()
                .collect(Collectors.toMap(OccupancyRepository.TripCount::tripId, Function.identity()));
        List<TripLevel> levels = ids.stream()
                .map(id -> {
                    OccupancyRepository.TripCount count = counted.get(id);
                    return new TripLevel(id, count == null ? OccupancyLevel.LOW
                            : OccupancyLevel.of(count.boardings(), count.capacity()));
                })
                .toList();
        return new LevelsResponse(serviceDate, levels);
    }
}
