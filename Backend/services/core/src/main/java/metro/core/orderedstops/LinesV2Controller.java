package metro.core.orderedstops;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Direction-aware public network consultation endpoints for RF-01/RF-02. */
@RestController
@RequestMapping("/api/v2/lines")
public class LinesV2Controller {

    private final DirectionalStopsQuery query;

    public LinesV2Controller(DirectionalStopsQuery query) {
        this.query = query;
    }

    @GetMapping
    public List<LineV2Response> findLines() {
        return query.findLines().stream()
                .map(line -> new LineV2Response(line.id(), line.designation(), line.directions()))
                .toList();
    }

    @GetMapping("/{lineId}/stops")
    public LineStopsV2Response findStops(
            @PathVariable String lineId, @RequestParam String directionId) {
        List<LineStopsV2Response.Stop> stops = query.findStops(lineId, directionId).stream()
                .map(stop -> new LineStopsV2Response.Stop(stop.stopId(), stop.stopName()))
                .toList();
        return new LineStopsV2Response(lineId, directionId, stops);
    }
}
