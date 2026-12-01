package metro.core.timetable;

import java.time.LocalTime;

/** A published time at one stop within a scheduled trip. */
public record ScheduledStopTime(String stopId, String stopName, LocalTime localTime, int dayOffset) {
}
