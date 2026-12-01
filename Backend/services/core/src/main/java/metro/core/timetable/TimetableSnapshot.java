package metro.core.timetable;

import java.util.List;

/** The effective source-backed timetable for one line direction and service-day category. */
public record TimetableSnapshot(TimetableSource source, List<ScheduledTrip> trips) {
}
