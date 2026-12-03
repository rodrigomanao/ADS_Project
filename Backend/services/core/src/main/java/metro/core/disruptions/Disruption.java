package metro.core.disruptions;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/**
 * A recorded disruption. The local period is the one sent by staff, empty for a trip; affected stops are sorted;
 * author and closer are names.
 */
record Disruption(UUID id, DisruptionType type, DisruptionScope scope, String lineId, String tripId,
        LocalDate serviceDate, String stopId, LocalDateTime localStart, LocalDateTime localEnd, Instant periodStart,
        Instant periodEnd, Integer delayMinutes, List<String> affectedStopIds, String notice, String createdBy,
        Instant createdAt, String closedBy, Instant closedAt) {

    DisruptionState state(Instant now) {
        if (closedAt != null) {
            return DisruptionState.CLOSED;
        }
        if (now.isBefore(periodStart)) {
            return DisruptionState.UPCOMING;
        }
        return now.isBefore(periodEnd) ? DisruptionState.ACTIVE : DisruptionState.ENDED;
    }
}
