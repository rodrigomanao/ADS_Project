package metro.core.orderedstops;

import java.util.List;

/** Data access boundary for the configured stop sequence of a line. */
public interface StopSequenceRepository {
    List<StopOnLine> findByLineId(String lineId);
}
