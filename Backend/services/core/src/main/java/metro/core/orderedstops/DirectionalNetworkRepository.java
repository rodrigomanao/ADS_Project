package metro.core.orderedstops;

import java.util.List;

/** Data access for direction-aware passenger network queries. */
public interface DirectionalNetworkRepository {
    List<DirectionalNetworkLine> findAllLinesWithDirections();

    boolean existsLine(String lineId);

    boolean existsDirection(String lineId, String directionId);

    List<StopOnDirection> findStops(String lineId, String directionId);
}
