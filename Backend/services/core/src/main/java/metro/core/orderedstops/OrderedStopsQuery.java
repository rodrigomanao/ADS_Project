package metro.core.orderedstops;

import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import metro.core.security.ApiException;
import metro.core.security.ErrorCode;
import org.springframework.stereotype.Service;

/** Query for available lines and a line's stops in their configured order. */
@Service
public final class OrderedStopsQuery {
    private final NetworkRepository repository;

    public OrderedStopsQuery(NetworkRepository repository) {
        this.repository = Objects.requireNonNull(repository);
    }

    public List<NetworkLine> findLines() {
        return repository.findAllLines();
    }

    public List<StopOnLine> findStopsForLine(String lineId) {
        Objects.requireNonNull(lineId);
        if (!repository.existsLine(lineId)) {
            throw new ApiException(ErrorCode.LINE_NOT_FOUND);
        }
        return repository.findByLineId(lineId).stream()
                .sorted(Comparator.comparingInt(StopOnLine::position))
                .toList();
    }
}
