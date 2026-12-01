package metro.core.orderedstops;

import java.util.List;
import java.util.Objects;
import metro.core.security.ApiException;
import metro.core.security.ErrorCode;
import org.springframework.stereotype.Service;

/** Queries public network data with direction-specific stop order. */
@Service
public final class DirectionalStopsQuery {
    private final DirectionalNetworkRepository repository;

    public DirectionalStopsQuery(DirectionalNetworkRepository repository) {
        this.repository = Objects.requireNonNull(repository);
    }

    public List<DirectionalNetworkLine> findLines() {
        return repository.findAllLinesWithDirections();
    }

    public List<StopOnDirection> findStops(String lineId, String directionId) {
        Objects.requireNonNull(lineId);
        Objects.requireNonNull(directionId);
        if (!repository.existsLine(lineId)) {
            throw new ApiException(ErrorCode.LINE_NOT_FOUND);
        }
        if (!repository.existsDirection(lineId, directionId)) {
            throw new ApiException(ErrorCode.DIRECTION_NOT_FOUND);
        }
        return repository.findStops(lineId, directionId);
    }
}
