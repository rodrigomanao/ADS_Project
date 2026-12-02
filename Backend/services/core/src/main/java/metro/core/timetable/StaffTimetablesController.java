package metro.core.timetable;

import jakarta.validation.Valid;
import java.util.List;
import metro.core.orderedstops.LineStopsV2Response;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Staff maintenance of stop sequences and timetables (contracts/network-timetables.md; RF-18, Q-05, Q-06). */
@RestController
@RequestMapping("/api/v2/staff/lines/{lineId}/directions/{directionId}")
@PreAuthorize("hasRole('STAFF')")
public class StaffTimetablesController {

    private final TimetableMaintenanceService maintenance;

    public StaffTimetablesController(TimetableMaintenanceService maintenance) {
        this.maintenance = maintenance;
    }

    @PutMapping("/stops")
    public LineStopsV2Response replaceStops(@PathVariable String lineId, @PathVariable String directionId,
            @Valid @RequestBody StopSequenceUpdateRequest request) {
        List<LineStopsV2Response.Stop> stops = maintenance.replaceStopSequence(lineId, directionId, request.stops())
                .stream()
                .map(stop -> new LineStopsV2Response.Stop(stop.stopId(), stop.stopName()))
                .toList();
        return new LineStopsV2Response(lineId, directionId, stops);
    }

    @PutMapping("/timetables/{serviceDayType}")
    @ResponseStatus(HttpStatus.CREATED)
    public TimetableVersionResponse replaceTimetable(@PathVariable String lineId, @PathVariable String directionId,
            @PathVariable String serviceDayType, @Valid @RequestBody TimetableUpdateRequest request) {
        return maintenance.replaceTimetable(lineId, directionId, serviceDayType, request);
    }
}
