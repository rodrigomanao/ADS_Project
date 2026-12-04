package metro.ticketing.occupancy;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

/**
 * The scheduled trips of core's timetables (feature 003): whether a trip exists on a service day (008 FR-013,
 * research R-04) and, for ticket validation, which stops it serves and when (007 FR-008, research V-05).
 */
public interface TripCatalogue {

    /** A stop of a trip: its scheduled time and how many days after the service day it falls. */
    record ScheduledStop(String stopId, LocalTime scheduledTime, int dayOffset) {
    }

    /** A trip of a line and direction, with its stops in order. */
    record ScheduledTrip(String tripId, List<ScheduledStop> stops) {

        public ScheduledTrip {
            stops = List.copyOf(stops);
        }

        public boolean serves(String stopId) {
            return stops.stream().anyMatch(stop -> stop.stopId().equals(stopId));
        }
    }

    /**
     * @return the trip if {@code tripId} is a trip of the timetable of that line, direction and service day
     * @throws CoreUnavailableException when the answer cannot be obtained now (a transient failure)
     */
    Optional<ScheduledTrip> trip(String lineId, String directionId, LocalDate serviceDate, String tripId);

    /**
     * @return true if {@code tripId} is a trip of the timetable of that line, direction and service day
     * @throws CoreUnavailableException when the answer cannot be obtained now (a transient failure)
     */
    default boolean exists(String lineId, String directionId, LocalDate serviceDate, String tripId) {
        return trip(lineId, directionId, serviceDate, tripId).isPresent();
    }

    /** core could not be asked; the validation should be tried again later, not rejected. */
    class CoreUnavailableException extends RuntimeException {
        public CoreUnavailableException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
