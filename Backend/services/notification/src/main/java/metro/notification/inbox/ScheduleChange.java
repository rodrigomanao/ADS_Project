package metro.notification.inbox;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.UUID;

/** A timetable saved by staff, as announced by feature 003 (its contract schedule-changed.md). */
public record ScheduleChange(String timetableVersionId, String lineId, String directionId, String serviceDayType,
        LocalDate effectiveFrom) {

    /** The claim of P-05: the same for every event of one version (P-11). */
    UUID id() {
        return UUID.nameUUIDFromBytes(("ScheduleChanged:" + timetableVersionId).getBytes(StandardCharsets.UTF_8));
    }
}
