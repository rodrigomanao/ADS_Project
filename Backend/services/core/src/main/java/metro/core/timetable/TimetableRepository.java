package metro.core.timetable;

import java.time.LocalDate;
import java.util.Optional;

/** Data access for effective, source-backed timetable versions. */
public interface TimetableRepository {
    Optional<TimetableSnapshot> findEffective(
            String lineId, String directionId, ServiceDayType serviceDayType, LocalDate serviceDate);
}
