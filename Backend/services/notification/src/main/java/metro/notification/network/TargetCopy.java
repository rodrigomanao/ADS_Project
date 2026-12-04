package metro.notification.network;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;
import java.util.Map;

/** What is known of a target when a passenger subscribes to it (data-model.md; C-04, C-10). */
public record TargetCopy(String label, List<String> lineIds, List<String> stopIds, List<String> tripIds, Copy copy) {

    /** The stored JSON; fields that the kind of target does not have are left out. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Copy(Map<String, String> names, List<DirectionName> directionNames, List<Direction> directions,
            String lineId, String directionId, String serviceDayType, List<Call> calls) {
    }

    /** A direction of a line, with the name shown. */
    public record DirectionName(String lineId, String directionId, String name) {
    }

    /** A direction of a line that serves the stop. */
    public record Direction(String lineId, String directionId) {
    }

    /** A scheduled call of the trip; {@code dayOffset} counts days from its service day. */
    public record Call(String stopId, String localTime, int dayOffset) {
    }
}
