package metro.ticketing.occupancy;

import java.time.LocalDate;

/** Whether a trip exists on a service day (008 FR-013, research R-04). */
public interface TripCatalogue {

    /**
     * @return true if {@code tripId} is a trip of the timetable of that line, direction and service day
     * @throws CoreUnavailableException when the answer cannot be obtained now (a transient failure)
     */
    boolean exists(String lineId, String directionId, LocalDate serviceDate, String tripId);

    /** core could not be asked; the validation should be tried again later, not rejected. */
    class CoreUnavailableException extends RuntimeException {
        public CoreUnavailableException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
