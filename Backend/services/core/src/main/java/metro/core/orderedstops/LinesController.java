package metro.core.orderedstops;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Public network consultation endpoints for RF-01 and RF-02. */
@RestController
@RequestMapping("/api/v1/lines")
public class LinesController {

    private final OrderedStopsQuery query;

    public LinesController(OrderedStopsQuery query) {
        this.query = query;
    }

    @GetMapping
    public List<LineResponse> findLines() {
        return query.findLines().stream()
                .map(line -> new LineResponse(line.id(), line.designation()))
                .toList();
    }

    @GetMapping("/{lineId}/stops")
    public LineStopsResponse findStops(@PathVariable String lineId) {
        List<LineStopsResponse.Stop> stops = query.findStopsForLine(lineId).stream()
                .map(stop -> new LineStopsResponse.Stop(stop.stopId(), stop.stopName()))
                .toList();
        return new LineStopsResponse(lineId, stops);
    }
}
