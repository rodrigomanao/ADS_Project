package metro.core.timetable;

import java.util.List;

/** A published trip and the stop times available from its source. */
public record ScheduledTrip(String tripId, List<ScheduledStopTime> stops) {
}
