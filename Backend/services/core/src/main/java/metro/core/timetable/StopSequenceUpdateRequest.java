package metro.core.timetable;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalTime;
import java.util.List;

/**
 * Body of PUT (and POST .../preview) /api/v2/staff/lines/{lineId}/directions/{directionId}/stops: the direction's
 * stops in travel order. Each entry names an existing stop ({@code stopId}), a new stop to create ({@code name}), or
 * an existing stop and its new name (both). {@code stopTimes} are times staff typed for trips the change would
 * otherwise leave with times going backwards (FR-010); it may be omitted.
 */
public record StopSequenceUpdateRequest(
        @NotEmpty List<@NotNull @Valid Entry> stops,
        List<@NotNull @Valid TypedStopTime> stopTimes) {

    public StopSequenceUpdateRequest {
        stopTimes = stopTimes == null ? List.of() : stopTimes;
    }

    /** Without typed times. */
    public StopSequenceUpdateRequest(List<Entry> stops) {
        this(stops, List.of());
    }

    /**
     * An existing stop by identifier, a new stop by name, or both to rename a stop. For a stop the direction did not
     * have (2026-12-03, @hramos08): {@code minutesFromPrevious} and {@code minutesToNext} give it a time in every trip
     * that runs between its neighbours, and move the later stops of those trips; {@code alsoIn} adds it to other
     * directions that run straight between the same two neighbours.
     */
    public record Entry(
            @Size(max = 255) String stopId,
            @Size(max = 100) String name,
            @Min(0) @Max(999) Integer minutesFromPrevious,
            @Min(0) @Max(999) Integer minutesToNext,
            @Size(max = 20) List<@NotNull @Valid DirectionRef> alsoIn) {

        public Entry {
            stopId = stopId == null || stopId.isBlank() ? null : stopId.trim();
            name = name == null || name.isBlank() ? null : name.trim();
            alsoIn = alsoIn == null ? List.of() : List.copyOf(alsoIn);
        }

        /** A stop without times or other directions. */
        public Entry(String stopId, String name) {
            this(stopId, name, null, null, List.of());
        }

        @AssertTrue(message = "give stopId, name or both")
        public boolean isNamed() {
            return stopId != null || name != null;
        }
    }

    /** Another direction to add a stop to. */
    public record DirectionRef(
            @NotBlank @Size(max = 255) String lineId, @NotBlank @Size(max = 255) String directionId) {
    }

    /** The new time of one stop of one trip, as staff typed it. */
    public record TypedStopTime(
            @NotBlank @Size(max = 255) String tripId, @NotBlank @Size(max = 255) String stopId,
            @NotNull LocalTime scheduledTime, @Min(0) int dayOffset) {
    }
}
