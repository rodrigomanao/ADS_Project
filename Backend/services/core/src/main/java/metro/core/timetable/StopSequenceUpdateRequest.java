package metro.core.timetable;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * Body of PUT /api/v2/staff/lines/{lineId}/directions/{directionId}/stops: the direction's stops in travel order.
 * Each entry names an existing stop ({@code stopId}), a new stop to create ({@code name}), or an existing stop and
 * its new name (both).
 */
public record StopSequenceUpdateRequest(@NotEmpty List<@NotNull @Valid Entry> stops) {

    /** An existing stop by identifier, a new stop by name, or both to rename a stop. */
    public record Entry(@Size(max = 255) String stopId, @Size(max = 100) String name) {

        public Entry {
            stopId = stopId == null || stopId.isBlank() ? null : stopId.trim();
            name = name == null || name.isBlank() ? null : name.trim();
        }

        @AssertTrue(message = "give stopId, name or both")
        public boolean isNamed() {
            return stopId != null || name != null;
        }
    }
}
