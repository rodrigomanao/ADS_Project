package metro.notification.inbox;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import metro.notification.inbox.Disruption.Scope;
import metro.notification.network.TargetCopy;
import metro.notification.network.TargetKind;
import metro.notification.subscriptions.ChangeType;

/**
 * Whether a disruption concerns a subscription (FR-010; the matching table of data-model.md), by the network copied
 * when subscribing (FR-027). Pure rules: no database, no clock.
 */
final class Matching {

    private static final ZoneId ZONE = ZoneId.of("Europe/Lisbon");

    /** Contains every kind of day and every date of the calendar (P-06). */
    private static final int MAX_DAYS = 400;

    /** A subscription, what is known of its target, and the day on which a trip stops being followed, if known. */
    record Followed(TargetKind kind, String targetId, TargetCopy target, LocalDate endsOn) {

        Followed(TargetKind kind, String targetId, TargetCopy target) {
            this(kind, targetId, target, null);
        }
    }

    private Matching() {
    }

    static boolean matches(Disruption disruption, Followed followed) {
        return switch (followed.kind()) {
            case LINE -> matchesLine(disruption, followed);
            case STOP -> matchesStop(disruption, followed);
            case TRIP -> matchesTrip(disruption, followed);
        };
    }

    /** Whether a new timetable concerns a subscription (FR-025; P-11). */
    static boolean matches(ScheduleChange change, Followed followed) {
        if (!followed.target().lineIds().contains(change.lineId())) {
            return false;
        }
        TargetCopy.Copy copy = followed.target().copy();
        return switch (followed.kind()) {
            case LINE -> true;
            case STOP -> copy.directions().contains(new TargetCopy.Direction(change.lineId(), change.directionId()));
            case TRIP -> change.directionId().equals(copy.directionId())
                    && change.serviceDayType().equals(copy.serviceDayType())
                    && change.effectiveFrom().equals(followed.endsOn());
        };
    }

    private static boolean matchesLine(Disruption disruption, Followed line) {
        return disruption.scope() == Scope.STOP
                ? anyStop(disruption, line.target().stopIds())
                : line.targetId().equals(disruption.lineId());
    }

    private static boolean matchesStop(Disruption disruption, Followed stop) {
        if (hasStops(disruption)) {
            return disruption.stopIds().contains(stop.targetId())
                    && (disruption.scope() != Scope.LINE || stop.target().lineIds().contains(disruption.lineId()));
        }
        return disruption.scope() == Scope.TRIP
                ? stop.target().tripIds().contains(disruption.tripId())
                : stop.target().lineIds().contains(disruption.lineId());
    }

    private static boolean matchesTrip(Disruption disruption, Followed trip) {
        if (disruption.scope() == Scope.TRIP) {
            return trip.targetId().equals(disruption.tripId())
                    && (trip.endsOn() == null || disruption.serviceDate().isBefore(trip.endsOn()));
        }
        TargetCopy.Copy copy = trip.target().copy();
        if (disruption.scope() == Scope.LINE && !copy.lineId().equals(disruption.lineId())) {
            return false;
        }
        List<TargetCopy.Call> calls = hasStops(disruption)
                ? copy.calls().stream().filter(call -> disruption.stopIds().contains(call.stopId())).toList()
                : copy.calls().stream().limit(1).toList();
        return !calls.isEmpty() && anyInPeriod(disruption, copy.serviceDayType(), calls, trip.endsOn());
    }

    /** Over the service days that can have a call in the period, each with the calls of the trip on it. */
    private static boolean anyInPeriod(Disruption disruption, String dayType, List<TargetCopy.Call> calls,
            LocalDate endsOn) {
        LocalDate first = disruption.periodStart().atZone(ZONE).toLocalDate().minusDays(1);
        LocalDate last = disruption.periodEnd().atZone(ZONE).toLocalDate();
        LocalDate limit = first.plusDays(MAX_DAYS);
        if (endsOn != null && endsOn.isBefore(limit)) {
            limit = endsOn; // a trip is followed until the day before (FR-026)
        }
        for (LocalDate day = first; !day.isAfter(last) && day.isBefore(limit); day = day.plusDays(1)) {
            LocalDate date = day;
            if (ServiceDayCalendar.categoryOf(date).equals(dayType)
                    && calls.stream().anyMatch(call -> inPeriod(disruption, scheduled(date, call)))) {
                return true;
            }
        }
        return false;
    }

    /** A time that the clock skips is moved forward, and one that happens twice is the first (004 NetworkTime). */
    private static Instant scheduled(LocalDate serviceDate, TargetCopy.Call call) {
        return serviceDate.plusDays(call.dayOffset()).atTime(LocalTime.parse(call.localTime())).atZone(ZONE)
                .toInstant();
    }

    private static boolean inPeriod(Disruption disruption, Instant instant) {
        return !instant.isBefore(disruption.periodStart()) && instant.isBefore(disruption.periodEnd());
    }

    private static boolean anyStop(Disruption disruption, List<String> stopIds) {
        return disruption.stopIds().stream().anyMatch(stopIds::contains);
    }

    /** Diversions and stop disruptions name the stops not served; delays and cancellations are of whole trips. */
    private static boolean hasStops(Disruption disruption) {
        return disruption.type() == ChangeType.DIVERSION || disruption.type() == ChangeType.STOP;
    }
}
