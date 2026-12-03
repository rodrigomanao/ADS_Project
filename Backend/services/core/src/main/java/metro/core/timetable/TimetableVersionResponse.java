package metro.core.timetable;

import java.time.LocalDate;

/** The saved timetable version returned to staff (contracts/network-timetables.md, staff maintenance). */
public record TimetableVersionResponse(
        String timetableVersionId,
        String lineId,
        String directionId,
        ServiceDayType serviceDayType,
        LocalDate effectiveFrom) {
}
