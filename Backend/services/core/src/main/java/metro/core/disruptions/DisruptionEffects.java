package metro.core.disruptions;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import metro.core.disruptions.ServiceDayTrips.Call;
import metro.core.disruptions.ServiceDayTrips.Trip;

/**
 * What disruptions change on one service day (Q-04, C-01, C-04; data-model.md). Pure rules: no database, no clock.
 * The scheduled trips themselves are not changed.
 */
final class DisruptionEffects {

    /** The public answer of contracts/disruptions-api.yaml; only disruptions with an effect are listed. */
    public record Answer(LocalDate serviceDate, List<Known> disruptions, List<TripEffect> trips,
            List<StopEffect> stops) {
    }

    /** What a passenger may know of a disruption: nothing about staff. */
    public record Known(UUID disruptionId, DisruptionType type, Instant periodStart, Instant periodEnd,
            String notice) {
    }

    /** The largest delay, or null; a cancelled trip has none. */
    public record TripEffect(String tripId, boolean cancelled, Integer delayMinutes, List<String> notServedStopIds,
            List<UUID> disruptionIds) {
    }

    /** A stop not served at this moment, on a line or, when null, on every line. */
    public record StopEffect(String stopId, String lineId, Instant until, List<UUID> disruptionIds) {
    }

    private record StopOfLine(String stopId, String lineId) {
    }

    private DisruptionEffects() {
    }

    /** The stops not served now only when asked for: they make sense for today. */
    static Answer of(LocalDate date, List<Trip> trips, List<Disruption> disruptions, Instant now, boolean withStops) {
        List<Disruption> open = disruptions.stream().filter(disruption -> disruption.closedAt() == null).toList();
        List<TripEffect> tripEffects = trips.stream().map(trip -> onTrip(date, trip, open))
                .filter(effect -> !effect.disruptionIds().isEmpty()).toList();
        List<StopEffect> stopEffects = withStops ? onStops(open, now) : List.of();

        Set<UUID> effective = new LinkedHashSet<>();
        tripEffects.forEach(effect -> effective.addAll(effect.disruptionIds()));
        stopEffects.forEach(effect -> effective.addAll(effect.disruptionIds()));
        List<Known> known = open.stream().filter(disruption -> effective.contains(disruption.id()))
                .map(disruption -> new Known(disruption.id(), disruption.type(), disruption.periodStart(),
                        disruption.periodEnd(), disruption.notice()))
                .toList();
        return new Answer(date, known, tripEffects, stopEffects);
    }

    private static TripEffect onTrip(LocalDate date, Trip trip, List<Disruption> disruptions) {
        boolean cancelled = false;
        Integer delay = null;
        Set<String> notServed = new LinkedHashSet<>();
        List<UUID> ids = new ArrayList<>();
        for (Disruption disruption : disruptions) {
            switch (disruption.type()) {
                case DELAY -> {
                    if (selects(disruption, date, trip)) {
                        delay = delay == null ? disruption.delayMinutes()
                                : Integer.valueOf(Math.max(delay, disruption.delayMinutes()));
                        ids.add(disruption.id());
                    }
                }
                case CANCELLATION -> {
                    if (selects(disruption, date, trip)) {
                        cancelled = true;
                        ids.add(disruption.id());
                    }
                }
                default -> { // DIVERSION and STOP: calls not served
                    List<String> stops = callsNotServed(disruption, date, trip);
                    if (!stops.isEmpty()) {
                        notServed.addAll(stops);
                        ids.add(disruption.id());
                    }
                }
            }
        }
        List<String> inOrder = trip.calls().stream().map(Call::stopId).filter(notServed::contains).distinct().toList();
        return new TripEffect(trip.tripId(), cancelled, cancelled ? null : delay, inOrder, List.copyOf(ids));
    }

    /** Delays and cancellations: the whole trip, by its departure from the first stop (C-01). */
    private static boolean selects(Disruption disruption, LocalDate date, Trip trip) {
        if (disruption.scope() == DisruptionScope.TRIP) {
            return isTrip(disruption, date, trip);
        }
        return trip.lineId().equals(disruption.lineId()) && !trip.calls().isEmpty()
                && inPeriod(disruption, trip.calls().getFirst().scheduled());
    }

    private static List<String> callsNotServed(Disruption disruption, LocalDate date, Trip trip) {
        return trip.calls().stream()
                .filter(call -> switch (disruption.scope()) {
                    case TRIP -> isTrip(disruption, date, trip)
                            && disruption.affectedStopIds().contains(call.stopId());
                    case LINE -> trip.lineId().equals(disruption.lineId())
                            && disruption.affectedStopIds().contains(call.stopId())
                            && inPeriod(disruption, call.scheduled());
                    case STOP -> call.stopId().equals(disruption.stopId()) && inPeriod(disruption, call.scheduled());
                })
                .map(Call::stopId).toList();
    }

    private static boolean isTrip(Disruption disruption, LocalDate date, Trip trip) {
        return trip.tripId().equals(disruption.tripId()) && date.equals(disruption.serviceDate());
    }

    private static boolean inPeriod(Disruption disruption, Instant instant) {
        return !instant.isBefore(disruption.periodStart()) && instant.isBefore(disruption.periodEnd());
    }

    /** Diversions of a trip are shown on the trip only (A-15). */
    private static List<StopEffect> onStops(List<Disruption> disruptions, Instant now) {
        Map<StopOfLine, StopEffect> found = new LinkedHashMap<>();
        for (Disruption disruption : disruptions) {
            if (disruption.scope() == DisruptionScope.TRIP || !inPeriod(disruption, now)) {
                continue;
            }
            List<String> stops = switch (disruption.type()) {
                case STOP -> List.of(disruption.stopId());
                case DIVERSION -> disruption.affectedStopIds();
                case DELAY, CANCELLATION -> List.of();
            };
            for (String stopId : stops) {
                found.merge(new StopOfLine(stopId, disruption.lineId()), new StopEffect(stopId, disruption.lineId(),
                        disruption.periodEnd(), List.of(disruption.id())), DisruptionEffects::together);
            }
        }
        return List.copyOf(found.values());
    }

    private static StopEffect together(StopEffect one, StopEffect other) {
        List<UUID> ids = new ArrayList<>(one.disruptionIds());
        ids.addAll(other.disruptionIds());
        return new StopEffect(one.stopId(), one.lineId(),
                one.until().isAfter(other.until()) ? one.until() : other.until(), List.copyOf(ids));
    }
}
