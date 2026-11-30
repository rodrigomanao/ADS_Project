package metro.core.orderedstops;

import java.util.List;

/** Data access for lines and their configured stop sequences. */
public interface NetworkRepository {
    List<NetworkLine> findAllLines();

    boolean existsLine(String lineId);

    List<StopOnLine> findByLineId(String lineId);
}
