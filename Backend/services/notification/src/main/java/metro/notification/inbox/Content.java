package metro.notification.inbox;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.function.Function;
import metro.notification.inbox.Disruption.Scope;
import metro.notification.inbox.Matching.Followed;
import metro.notification.network.TargetCopy;
import metro.notification.subscriptions.ChangeType;

/**
 * What a notification keeps, as it was when processed (P-07): the disruption, the names known from the copies of the
 * subscriptions that matched, and their labels. Fields without a value are left out.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record Content(ChangeType type, Scope scope, Named line, String tripId, Named direction, LocalDate serviceDate,
        Instant departureAt, List<Named> stops, Instant periodStart, Instant periodEnd, Integer delayMinutes,
        String notice, List<String> because) {

    /** An identifier with its name, or with itself when no name is known. */
    public record Named(String id, String name) {
    }

    /** The period of a disruption of a trip starts when the trip leaves its first stop (004 A-09). */
    static Content of(Disruption disruption, List<Followed> matched) {
        boolean trip = disruption.scope() == Scope.TRIP;
        List<Named> stops = new ArrayList<>();
        disruption.stopIds().forEach(stopId -> stops.add(named(stopId, matched)));
        return new Content(disruption.type(), disruption.scope(),
                disruption.lineId() == null ? null : named(disruption.lineId(), matched),
                disruption.tripId(),
                trip ? direction(disruption, matched) : null,
                disruption.serviceDate(),
                trip ? disruption.periodStart() : null,
                stops, disruption.periodStart(), disruption.periodEnd(), disruption.delayMinutes(),
                disruption.notice(), matched.stream().map(followed -> followed.target().label()).toList());
    }

    private static Named named(String id, List<Followed> matched) {
        return new Named(id, firstKnown(id, matched, copy -> copy.names().get(id)));
    }

    private static Named direction(Disruption disruption, List<Followed> matched) {
        String id = disruption.directionId();
        return new Named(id, firstKnown(id, matched, copy -> copy.directionNames().stream()
                .filter(name -> name.lineId().equals(disruption.lineId()) && name.directionId().equals(id))
                .map(TargetCopy.DirectionName::name).findFirst().orElse(null)));
    }

    private static String firstKnown(String id, List<Followed> matched, Function<TargetCopy.Copy, String> name) {
        return matched.stream().map(followed -> name.apply(followed.target().copy())).filter(Objects::nonNull)
                .findFirst().orElse(id);
    }
}
