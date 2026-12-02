package metro.core.disruptions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import metro.core.disruptions.DisruptionEffects.StopEffect;
import metro.core.disruptions.DisruptionEffects.TripEffect;
import metro.core.disruptions.ServiceDayTrips.Call;
import metro.core.disruptions.ServiceDayTrips.Trip;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;

/** 004 T019: what each disruption changes (Q-04, C-01, C-04; effects table of data-model.md), in Lisbon time. */
class DisruptionEffectsTest {

    /** Winter: Lisbon is UTC. */
    private static final LocalDate DATE = LocalDate.parse("2026-12-03");

    private static final List<Trip> TRIPS = List.of(
            trip("early", "line-1", "outbound", "09:50", "10:05", "10:20"),
            trip("first", "line-1", "outbound", "10:00", "10:15", "10:30"),
            trip("return", "line-1", "return", "11:59", "12:00", "12:10"),
            trip("at-end", "line-1", "outbound", "12:00", "12:15", "12:30"),
            trip("other", "line-2", "outbound", "10:00", "10:15", "10:30"),
            trip("night", "line-1", "outbound", "23:50", "24:10", "24:30"));

    @Test
    void lineDelayAffectsWholeTripsThatLeaveTheirFirstStopInThePeriod() {
        List<TripEffect> effects = of(lineDelay("10:00", "12:00", 10)).trips();

        assertThat(effects).extracting(TripEffect::tripId, TripEffect::cancelled, TripEffect::delayMinutes)
                .containsExactly(tuple("first", false, 10), tuple("return", false, 10));
        assertThat(effects).allSatisfy(effect -> assertThat(effect.notServedStopIds()).isEmpty());
    }

    @Test
    void lineCancellationSelectsTheSameTrips() {
        assertThat(of(lineCancellation("10:00", "12:00")).trips())
                .extracting(TripEffect::tripId, TripEffect::cancelled, TripEffect::delayMinutes)
                .containsExactly(tuple("first", true, null), tuple("return", true, null));
    }

    @ParameterizedTest
    @EnumSource(value = DisruptionType.class, names = "STOP", mode = EnumSource.Mode.EXCLUDE)
    void tripScopeAffectsThatTripOnItsDateOnly(DisruptionType type) {
        assertThat(of(ofTrip(type, "night", DATE, 5, "a")).trips()).extracting(TripEffect::tripId)
                .containsExactly("night");
        assertThat(of(ofTrip(type, "night", DATE.minusDays(1), 5, "a")).trips()).isEmpty();
    }

    @Test
    void lineDiversionMarksTheCallsInThePeriod() {
        // "early" calls at b at 10:05, after it left its first stop; "return" calls there exactly at the end.
        assertThat(of(lineDiversion("10:05", "12:00", "b")).trips())
                .extracting(TripEffect::tripId, TripEffect::notServedStopIds)
                .containsExactly(tuple("early", List.of("b")), tuple("first", List.of("b")));
    }

    @Test
    void tripDiversionMarksItsStops() {
        assertThat(of(ofTrip(DisruptionType.DIVERSION, "night", DATE, null, "a", "c")).trips())
                .extracting(TripEffect::tripId, TripEffect::notServedStopIds, TripEffect::cancelled,
                        TripEffect::delayMinutes)
                .containsExactly(tuple("night", List.of("a", "c"), false, null));
    }

    @Test
    void stopDisruptionMarksEveryLineInThePeriod() {
        assertThat(of(stop("b", "10:05", "10:16")).trips())
                .extracting(TripEffect::tripId, TripEffect::notServedStopIds)
                .containsExactly(tuple("early", List.of("b")), tuple("first", List.of("b")),
                        tuple("other", List.of("b")));
    }

    @ParameterizedTest
    @CsvSource({
        "10:00:00, 10:00:01, true", "09:59:59, 10:00:00, false", "10:00:01, 10:30:00, false",
        "09:00:00, 10:00:00.000001, true"
    })
    void periodStartIsIncludedAndEndExcluded(String start, String end, boolean affected) {
        assertThat(of(lineDelay(start, end, 1)).trips().stream()
                .anyMatch(effect -> effect.tripId().equals("first"))).isEqualTo(affected);
        assertThat(of(lineDiversion(start, end, "a")).trips().stream()
                .anyMatch(effect -> effect.tripId().equals("first"))).isEqualTo(affected);
        assertThat(of(stop("a", start, end)).trips().stream()
                .anyMatch(effect -> effect.tripId().equals("first"))).isEqualTo(affected);
    }

    @Test
    void tripAfterMidnightIsSelectedByItsRealTimes() {
        assertThat(of(lineCancellation("23:50", "24:00")).trips())
                .extracting(TripEffect::tripId).containsExactly("night");
        assertThat(of(lineCancellation("24:00", "25:00")).trips()).isEmpty();
        assertThat(of(stop("b", "24:00", "24:20")).trips())
                .extracting(TripEffect::tripId, TripEffect::notServedStopIds)
                .containsExactly(tuple("night", List.of("b")));
    }

    @Test
    void periodOverSeveralDaysAffectsTheTripsOfThisOne() {
        Disruption disruption = line(DisruptionType.DELAY, DATE.minusDays(1), "00:00", "47:59", 3);

        assertThat(of(disruption).trips()).extracting(TripEffect::tripId)
                .containsExactly("early", "first", "return", "at-end", "night");
    }

    @Test
    void closedHasNoEffect() {
        Disruption open = lineDelay("10:00", "12:00", 10);
        Disruption closed = new Disruption(open.id(), open.type(), open.scope(), open.lineId(), null, null, null,
                open.localStart(), open.localEnd(), open.periodStart(), open.periodEnd(), 10, List.of(), null,
                "Ana Staff", at("05:00"), "Rui Staff", at("10:30"));
        Disruption stop = stop("b", "10:00", "11:00");
        Disruption closedStop = new Disruption(stop.id(), stop.type(), stop.scope(), null, null, null, "b",
                stop.localStart(), stop.localEnd(), stop.periodStart(), stop.periodEnd(), null, List.of(), null,
                "Ana Staff", at("05:00"), "Rui Staff", at("10:30"));

        DisruptionEffects.Answer answer =
                DisruptionEffects.of(DATE, TRIPS, List.of(closed, closedStop), at("10:40"), true);
        assertThat(answer.trips()).isEmpty();
        assertThat(answer.stops()).isEmpty();
        assertThat(answer.disruptions()).isEmpty();
    }

    @ParameterizedTest
    @CsvSource({"06:00", "11:00", "12:30"})
    void tripsStayAffectedBeforeAndAfterThePeriod(String now) {
        assertThat(DisruptionEffects.of(DATE, TRIPS, List.of(lineDelay("10:00", "12:00", 10)), at(now), true).trips())
                .hasSize(2);
    }

    @Test
    void severalOnOneTripFollowTheClarification() {
        Disruption five = lineDelay("10:00", "10:01", 5);
        Disruption ten = ofTrip(DisruptionType.DELAY, "first", DATE, 10);
        Disruption cancelled = lineCancellation("10:00", "10:01");

        assertThat(of(five, ten).trips()).containsExactly(
                new TripEffect("first", false, 10, List.of(), List.of(five.id(), ten.id())));
        assertThat(of(ten, five).trips().getFirst().delayMinutes()).isEqualTo(10);
        assertThat(of(five, cancelled, ten).trips()).containsExactly(
                new TripEffect("first", true, null, List.of(), List.of(five.id(), cancelled.id(), ten.id())));
    }

    @Test
    void notServedMarksAddUpInTheOrderOfTheTripAndStayWithADelay() {
        Disruption stop = stop("c", "10:00", "11:00");
        Disruption diversion = lineDiversion("10:00", "11:00", "a", "c");
        Disruption delay = ofTrip(DisruptionType.DELAY, "first", DATE, 4);

        assertThat(of(stop, diversion, delay).trips()).contains(new TripEffect("first", false, 4, List.of("a", "c"),
                List.of(stop.id(), diversion.id(), delay.id())));
    }

    @Test
    void periodThatSelectsNothingHasNoEffectAndIsNotListed() {
        DisruptionEffects.Answer answer = of(lineDelay("03:00", "04:00", 5));

        assertThat(answer).isEqualTo(new DisruptionEffects.Answer(DATE, List.of(), List.of(), List.of()));
    }

    @Test
    void onlyDisruptionsWithAnEffectAreListedWithWhatPassengersMayKnow() {
        Disruption diversion = lineDiversion("10:00", "12:00", "b");
        Disruption nothing = lineDelay("03:00", "04:00", 5);

        assertThat(of(nothing, diversion).disruptions()).containsExactly(new DisruptionEffects.Known(diversion.id(),
                DisruptionType.DIVERSION, diversion.periodStart(), diversion.periodEnd(), "Road works."));
    }

    @Test
    void stopsOfALineAreThoseNotServedNow() {
        Disruption stop = stop("b", "10:00", "11:00");
        Disruption diversion = lineDiversion("10:00", "12:00", "b", "c");
        List<Disruption> all = List.of(stop, diversion, ofTrip(DisruptionType.DIVERSION, "first", DATE, null, "a"),
                stop("a", "15:00", "16:00"));

        assertThat(DisruptionEffects.of(DATE, TRIPS, all, at("10:00"), true).stops()).containsExactlyInAnyOrder(
                new StopEffect("b", null, stop.periodEnd(), List.of(stop.id())),
                new StopEffect("b", "line-1", diversion.periodEnd(), List.of(diversion.id())),
                new StopEffect("c", "line-1", diversion.periodEnd(), List.of(diversion.id())));
        assertThat(DisruptionEffects.of(DATE, TRIPS, all, at("11:00"), true).stops())
                .extracting(StopEffect::stopId, StopEffect::lineId)
                .containsExactlyInAnyOrder(tuple("b", "line-1"), tuple("c", "line-1"));
        assertThat(DisruptionEffects.of(DATE, TRIPS, all, at("12:00"), true).stops()).isEmpty();
        assertThat(DisruptionEffects.of(DATE, TRIPS, all, at("09:59:59"), true).stops()).isEmpty();
        assertThat(DisruptionEffects.of(DATE, TRIPS, all, at("10:00"), false).stops()).as("yesterday").isEmpty();
    }

    @Test
    void sameStopUnderSeveralNowLastsUntilTheLastEnd() {
        Disruption first = stop("b", "10:00", "11:00");
        Disruption second = stop("b", "10:30", "12:00");

        assertThat(DisruptionEffects.of(DATE, TRIPS, List.of(second, first), at("10:45"), true).stops())
                .containsExactly(new StopEffect("b", null, second.periodEnd(), List.of(second.id(), first.id())));
    }

    @Test
    void stopNotServedNowIsListedEvenWithoutATripThen() {
        DisruptionEffects.Answer answer =
                DisruptionEffects.of(DATE, TRIPS, List.of(stop("b", "03:00", "04:00")), at("03:30"), true);

        assertThat(answer.trips()).isEmpty();
        assertThat(answer.stops()).hasSize(1);
        assertThat(answer.disruptions()).hasSize(1);
    }

    @Test
    void summerTimeIsTakenIntoAccount() {
        LocalDate summer = LocalDate.parse("2027-07-01");
        Disruption disruption = line(DisruptionType.DELAY, summer, "10:00", "10:01", 5);

        assertThat(disruption.periodStart()).isEqualTo("2027-07-01T09:00:00Z");
        assertThat(DisruptionEffects.of(summer, List.of(trip(summer, "t", "line-1", "outbound", "10:00", "10:15")),
                List.of(disruption), at("10:00"), true).trips()).hasSize(1);
    }

    /** The clock goes back on 2027-10-31 at 02:00: a trip of 01:30 runs the first time, 00:30 UTC. */
    @Test
    void repeatedHourIsTheFirstOne() {
        LocalDate autumn = LocalDate.parse("2027-10-31");
        Trip trip = trip(autumn, "t", "line-1", "outbound", "01:30", "02:30");
        Disruption period = line(DisruptionType.CANCELLATION, autumn, "01:30", "01:31", null);

        assertThat(trip.calls().getFirst().scheduled()).isEqualTo("2027-10-31T00:30:00Z");
        assertThat(DisruptionEffects.of(autumn, List.of(trip), List.of(period), at("10:00"), true).trips())
                .extracting(TripEffect::cancelled).containsExactly(true);
    }

    /** The clock goes forward on 2027-03-28 at 01:00: the night trip of the day before keeps its duration. */
    @Test
    void skippedHourMovesTheTimesForward() {
        LocalDate day = LocalDate.parse("2027-03-27");
        Trip trip = trip(day, "t", "line-1", "outbound", "24:50", "25:10", "25:40");
        Disruption diversion = line(DisruptionType.DIVERSION, day, "26:10", "26:11", null, "b", "c");

        assertThat(trip.calls().get(1).scheduled()).isEqualTo("2027-03-28T01:10:00Z");
        assertThat(DisruptionEffects.of(day, List.of(trip), List.of(diversion), at("10:00"), true).trips())
                .extracting(TripEffect::notServedStopIds).containsExactly(List.of("b"));
    }

    private static DisruptionEffects.Answer of(Disruption... disruptions) {
        return DisruptionEffects.of(DATE, TRIPS, List.of(disruptions), at("06:00"), true);
    }

    private static Disruption lineDelay(String start, String end, int minutes) {
        return line(DisruptionType.DELAY, DATE, start, end, minutes);
    }

    private static Disruption lineCancellation(String start, String end) {
        return line(DisruptionType.CANCELLATION, DATE, start, end, null);
    }

    private static Disruption lineDiversion(String start, String end, String... stops) {
        return line(DisruptionType.DIVERSION, DATE, start, end, null, stops);
    }

    private static Disruption line(DisruptionType type, LocalDate date, String start, String end, Integer delay,
            String... stops) {
        return disruption(type, DisruptionScope.LINE, "line-1", null, null, null, local(date, start),
                local(date, end), delay, stops);
    }

    private static Disruption stop(String stopId, String start, String end) {
        return disruption(DisruptionType.STOP, DisruptionScope.STOP, null, null, null, stopId, local(DATE, start),
                local(DATE, end), null);
    }

    /** With a period that selects nothing, because the trip and its date decide. */
    private static Disruption ofTrip(DisruptionType type, String tripId, LocalDate date, Integer delay,
            String... stops) {
        return disruption(type, DisruptionScope.TRIP, "line-1", tripId, date, null, local(DATE, "03:00"),
                local(DATE, "03:01"), type == DisruptionType.DELAY ? delay : null,
                type == DisruptionType.DIVERSION ? stops : new String[0]);
    }

    private static Disruption disruption(DisruptionType type, DisruptionScope scope, String lineId, String tripId,
            LocalDate serviceDate, String stopId, LocalDateTime start, LocalDateTime end, Integer delay,
            String... stops) {
        return new Disruption(UUID.randomUUID(), type, scope, lineId, tripId, serviceDate, stopId, start, end,
                NetworkTime.instantOf(start).orElseThrow(), NetworkTime.instantOf(end).orElseThrow(), delay,
                List.of(stops), type == DisruptionType.DIVERSION ? "Road works." : null, "Ana Staff", at("05:00"),
                null, null);
    }

    private static Instant at(String time) {
        return NetworkTime.instantOf(local(DATE, time)).orElseThrow();
    }

    /** Hours from 24 are of the next day. */
    private static LocalDateTime local(LocalDate date, String time) {
        int hour = Integer.parseInt(time.substring(0, 2));
        return date.plusDays(hour / 24).atTime(LocalTime.parse("00" + time.substring(2))).plusHours(hour % 24);
    }

    private static Trip trip(String tripId, String lineId, String directionId, String... times) {
        return trip(DATE, tripId, lineId, directionId, times);
    }

    /** Stops a, b, c. */
    private static Trip trip(LocalDate date, String tripId, String lineId, String directionId, String... times) {
        List<Call> calls = new ArrayList<>();
        for (int i = 0; i < times.length; i++) {
            LocalDateTime local = local(date, times[i]);
            int offset = local.toLocalDate().equals(date) ? 0 : 1;
            calls.add(new Call(String.valueOf((char) ('a' + i)),
                    NetworkTime.scheduled(date, offset, local.toLocalTime())));
        }
        return new Trip(tripId, lineId, directionId, List.copyOf(calls));
    }
}
