package metro.core.timetable;

import java.time.LocalDate;
import java.util.List;
import metro.core.orderedstops.LineStopsV2Response;

/** Answers of the staff stop-sequence operations (contracts/network-timetables.md, D-5). */
public final class StopSequenceChangeResponses {

    private StopSequenceChangeResponses() {
    }

    /** A line direction. */
    public record DirectionRef(String lineId, String directionId) {
    }

    /** {@code 200} of the PUT: the edited direction's saved stops and the other directions the change reached. */
    public record Saved(
            String lineId, String directionId, List<LineStopsV2Response.Stop> stops,
            List<DirectionRef> changedDirections) {
    }

    /** {@code 200} of the preview: what would change, and the trips whose times would go backwards. */
    public record Preview(List<Change> changes, List<TripNeedingTimes> tripsNeedingTimes) {
    }

    /** One direction whose order would change; a stop the change would create has a null {@code stopId}. */
    public record Change(
            String lineId, String directionId, boolean propagated, List<LineStopsV2Response.Stop> before,
            List<LineStopsV2Response.Stop> after) {
    }

    /** A trip whose times would go backwards, with its stops in the new order. */
    public record TripNeedingTimes(
            String lineId, String directionId, String timetableVersionId, ServiceDayType serviceDayType,
            LocalDate effectiveFrom, String tripId, List<TimetableResponse.StopTime> stops) {
    }
}
