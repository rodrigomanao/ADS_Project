package metro.ticketing.validation;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.Optional;
import metro.ticketing.occupancy.TripCatalogue;
import metro.ticketing.occupancy.TripCatalogue.ScheduledTrip;
import org.springframework.stereotype.Component;

/**
 * The service day of a validation and the trip it names (007 FR-008, A-07, research V-06). The network's day is
 * Portugal's: a trip of yesterday that runs past midnight keeps yesterday as its service day until its last
 * scheduled stop time; otherwise the service day is today.
 */
@Component
public class ServiceDayResolver {

    public static final ZoneId NETWORK = ZoneId.of("Europe/Lisbon");

    /** The service day and the trip of that day, or no trip when it is not scheduled then. */
    public record Resolved(LocalDate serviceDate, Optional<ScheduledTrip> trip) {
    }

    private final TripCatalogue trips;

    public ServiceDayResolver(TripCatalogue trips) {
        this.trips = trips;
    }

    /**
     * @throws TripCatalogue.CoreUnavailableException when core's timetables cannot be consulted now
     */
    public Resolved resolve(String lineId, String directionId, String tripId, Instant now) {
        LocalDateTime local = LocalDateTime.ofInstant(now, NETWORK);
        LocalDate today = local.toLocalDate();
        LocalDate yesterday = today.minusDays(1);
        Optional<ScheduledTrip> late = trips.trip(lineId, directionId, yesterday, tripId)
                .filter(trip -> stillRunning(trip, yesterday, local));
        if (late.isPresent()) {
            return new Resolved(yesterday, late);
        }
        return new Resolved(today, trips.trip(lineId, directionId, today, tripId));
    }

    /** Whether a trip of a service day crosses midnight and has not reached its last scheduled stop time. */
    static boolean stillRunning(ScheduledTrip trip, LocalDate serviceDate, LocalDateTime local) {
        if (trip.stops().stream().noneMatch(stop -> stop.dayOffset() >= 1)) {
            return false;
        }
        return trip.stops().stream()
                .map(stop -> serviceDate.plusDays(stop.dayOffset()).atTime(stop.scheduledTime()))
                .max(Comparator.naturalOrder())
                .filter(last -> !local.isAfter(last))
                .isPresent();
    }
}
