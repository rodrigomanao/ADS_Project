package metro.core.orderedstops;

import java.util.Comparator;
import java.util.List;
import java.util.Objects;

/** Query for a line's stop names in their configured order. */
public final class OrderedStopsQuery {
    private final StopSequenceRepository repository;

    public OrderedStopsQuery(StopSequenceRepository repository) {
        this.repository = Objects.requireNonNull(repository);
    }

    public List<String> findStopsForLine(String lineId) {
        Objects.requireNonNull(lineId);
        return repository.findByLineId(lineId).stream()
                .sorted(Comparator.comparingInt(StopOnLine::position))
                .map(StopOnLine::stopName)
                .toList();
    }
}
