package metro.core.disruptions;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** A disruption as staff see it (disruptions-api.yaml); people by name only. */
public record DisruptionResponse(UUID disruptionId, DisruptionType type, DisruptionScope scope, String lineId,
        String tripId, LocalDate serviceDate, String stopId, Instant periodStart, Instant periodEnd,
        Integer delayMinutes, List<String> affectedStopIds, String notice, DisruptionState state, String createdBy,
        Instant createdAt, String closedBy, Instant closedAt) {

    static DisruptionResponse from(Disruption disruption, Instant now) {
        return new DisruptionResponse(disruption.id(), disruption.type(), disruption.scope(), disruption.lineId(),
                disruption.tripId(), disruption.serviceDate(), disruption.stopId(), disruption.periodStart(),
                disruption.periodEnd(), disruption.delayMinutes(), disruption.affectedStopIds(), disruption.notice(),
                disruption.state(now), disruption.createdBy(), disruption.createdAt(), disruption.closedBy(),
                disruption.closedAt());
    }
}
