package metro.core.timetable;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import metro.core.orderedstops.DirectionalNetworkRepository;
import metro.core.security.ApiException;
import metro.core.security.ErrorCode;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Timetable versions for the staff history (011 US3, FR-009; contracts/history-api.yaml). Read only. */
@RestController
@RequestMapping("/api/v2/staff/lines/{lineId}/directions/{directionId}/timetables/{serviceDayType}/versions")
@PreAuthorize("hasRole('STAFF')")
public class StaffTimetableVersionsController {

    private static final ZoneId NETWORK_ZONE = ZoneId.of("Europe/Lisbon");

    /** A version as listed; {@code inEffect} is for today in Lisbon. */
    public record Summary(String timetableVersionId, String lineId, String directionId,
            ServiceDayType serviceDayType, LocalDate effectiveFrom, LocalDate effectiveTo, String sourceDocumentName,
            String sourceUrl, Instant retrievedAt, boolean inEffect) {

        static Summary of(TimetableVersionHistory.Version version, LocalDate today) {
            return new Summary(version.timetableVersionId(), version.lineId(), version.directionId(),
                    version.serviceDayType(), version.effectiveFrom(), version.effectiveTo(),
                    version.sourceDocumentName(), version.sourceUrl(), version.retrievedAt(),
                    version.appliesOn(today));
        }
    }

    /** One version with its trips, in the shape of the passenger timetable answer of 003. */
    public record Detail(String timetableVersionId, String lineId, String directionId,
            ServiceDayType serviceDayType, LocalDate effectiveFrom, LocalDate effectiveTo, String sourceDocumentName,
            String sourceUrl, Instant retrievedAt, boolean inEffect, List<TimetableResponse.Trip> trips) {
    }

    private final DirectionalNetworkRepository network;
    private final TimetableVersionHistory history;
    private final Clock clock;

    public StaffTimetableVersionsController(DirectionalNetworkRepository network, TimetableVersionHistory history,
            Clock clock) {
        this.network = network;
        this.history = history;
        this.clock = clock;
    }

    @GetMapping
    public List<Summary> versions(@PathVariable String lineId, @PathVariable String directionId,
            @PathVariable String serviceDayType) {
        ServiceDayType type = checked(lineId, directionId, serviceDayType);
        LocalDate today = today();
        return history.versions(lineId, directionId, type).stream().map(v -> Summary.of(v, today)).toList();
    }

    @GetMapping("/{timetableVersionId}")
    public Detail version(@PathVariable String lineId, @PathVariable String directionId,
            @PathVariable String serviceDayType, @PathVariable String timetableVersionId) {
        ServiceDayType type = checked(lineId, directionId, serviceDayType);
        TimetableVersionHistory.Version version = history.version(lineId, directionId, type, timetableVersionId)
                .orElseThrow(() -> new ApiException(ErrorCode.TIMETABLE_VERSION_NOT_FOUND));
        Summary summary = Summary.of(version, today());
        TimetableResponse trips = TimetableResponse.from(lineId, directionId, type,
                new TimetableSnapshot(null, history.trips(timetableVersionId)));
        return new Detail(summary.timetableVersionId(), summary.lineId(), summary.directionId(),
                summary.serviceDayType(), summary.effectiveFrom(), summary.effectiveTo(),
                summary.sourceDocumentName(), summary.sourceUrl(), summary.retrievedAt(), summary.inEffect(),
                trips.trips());
    }

    private ServiceDayType checked(String lineId, String directionId, String serviceDayType) {
        ServiceDayType type = ServiceDayType.parse(serviceDayType);
        if (!network.existsLine(lineId)) {
            throw new ApiException(ErrorCode.LINE_NOT_FOUND);
        }
        if (!network.existsDirection(lineId, directionId)) {
            throw new ApiException(ErrorCode.DIRECTION_NOT_FOUND);
        }
        return type;
    }

    private LocalDate today() {
        return LocalDate.ofInstant(clock.instant(), NETWORK_ZONE);
    }
}
