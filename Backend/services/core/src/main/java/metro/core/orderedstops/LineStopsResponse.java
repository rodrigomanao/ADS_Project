package metro.core.orderedstops;

import java.util.List;

/** Public ordered-stop response for one line. */
public record LineStopsResponse(String lineId, List<Stop> stops) {

    /** A stop as shown to a passenger. */
    public record Stop(String stopId, String name) {
    }
}
