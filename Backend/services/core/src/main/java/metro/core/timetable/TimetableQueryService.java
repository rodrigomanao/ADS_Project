package metro.core.timetable;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Objects;
import metro.core.orderedstops.DirectionalNetworkRepository;
import metro.core.security.ApiException;
import metro.core.security.ErrorCode;
import org.springframework.stereotype.Service;

/** Applies line/direction validation and effective-date rules to passenger timetable queries. */
@Service
public final class TimetableQueryService {
    private static final ZoneId NETWORK_ZONE = ZoneId.of("Europe/Lisbon");

    private final DirectionalNetworkRepository networkRepository;
    private final TimetableRepository timetableRepository;
    private final Clock clock;

    public TimetableQueryService(
            DirectionalNetworkRepository networkRepository, TimetableRepository timetableRepository) {
        this.networkRepository = Objects.requireNonNull(networkRepository);
        this.timetableRepository = Objects.requireNonNull(timetableRepository);
        this.clock = Clock.system(NETWORK_ZONE);
    }

    public TimetableResponse findTimetable(String lineId, String directionId, String rawServiceDayType) {
        ServiceDayType serviceDayType = ServiceDayType.parse(rawServiceDayType);
        if (!networkRepository.existsLine(lineId)) {
            throw new ApiException(ErrorCode.LINE_NOT_FOUND);
        }
        if (!networkRepository.existsDirection(lineId, directionId)) {
            throw new ApiException(ErrorCode.DIRECTION_NOT_FOUND);
        }

        LocalDate serviceDate = LocalDate.now(clock.withZone(NETWORK_ZONE));
        TimetableSnapshot snapshot = timetableRepository
                .findEffective(lineId, directionId, serviceDayType, serviceDate)
                .orElse(null);
        return TimetableResponse.from(lineId, directionId, serviceDayType, snapshot);
    }
}
