package metro.notification.inbox;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import metro.notification.subscriptions.ChangeType;

/**
 * A disruption as announced by feature 004 (its contract disruption-created.md). The fields that the type and scope do
 * not have are null, and {@code stopIds}, the stops not served, is empty.
 */
public record Disruption(UUID id, ChangeType type, Scope scope, String lineId, String directionId, String tripId,
        LocalDate serviceDate, List<String> stopIds, Instant periodStart, Instant periodEnd, Integer delayMinutes,
        String notice) {

    /** What was disrupted. */
    public enum Scope {
        LINE, TRIP, STOP
    }
}
