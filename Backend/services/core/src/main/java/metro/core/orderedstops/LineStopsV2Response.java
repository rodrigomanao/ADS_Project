package metro.core.orderedstops;

import java.util.List;

/** Public ordered-stop response for one line direction. */
public record LineStopsV2Response(String lineId, String directionId, List<Stop> stops) {

    /** A stop as shown to a passenger. */
    public record Stop(String stopId, String name) {
    }
}
