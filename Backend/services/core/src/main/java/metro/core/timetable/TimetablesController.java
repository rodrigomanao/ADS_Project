package metro.core.timetable;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Public timetable consultation endpoint for RF-03/RF-04. */
@RestController
@RequestMapping("/api/v2/lines/{lineId}/timetables")
public class TimetablesController {

    private final TimetableQueryService query;

    public TimetablesController(TimetableQueryService query) {
        this.query = query;
    }

    @GetMapping
    public TimetableResponse findTimetable(
            @PathVariable String lineId,
            @RequestParam String directionId,
            @RequestParam String serviceDayType) {
        return query.findTimetable(lineId, directionId, serviceDayType);
    }
}
