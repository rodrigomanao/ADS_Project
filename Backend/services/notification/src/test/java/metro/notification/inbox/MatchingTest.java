package metro.notification.inbox;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import metro.notification.inbox.Disruption.Scope;
import metro.notification.network.TargetCopy;
import metro.notification.network.TargetKind;
import metro.notification.subscriptions.ChangeType;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;

/**
 * 009 T020: every cell of the matching table (data-model.md; FR-010), over the copied network only (FR-027).
 *
 * <p>Network: l1 has stops a, b, c, d and its short trips end at b; l2 has b, e. The trip t1 of l1 runs on weekdays,
 * at a 10:00, b 10:15, c 10:30; "short" calls at a and b only. 2026-12-03 is a Thursday, and Lisbon is at UTC.
 */
class MatchingTest {

    private static final Matching.Followed LINE = line("l1", "a", "b", "c", "d");
    private static final Matching.Followed STOP_A = stop("a", List.of("l1"), "t1", "short");
    private static final Matching.Followed STOP_B = stop("b", List.of("l1", "l2"), "t1", "short", "t2");
    private static final Matching.Followed STOP_C = stop("c", List.of("l1"), "t1");
    private static final Matching.Followed STOP_E = stop("e", List.of("l2"), "t2");
    private static final Matching.Followed TRIP = trip("t1", "WEEKDAY", "a 10:00", "b 10:15", "c 10:30");
    private static final Matching.Followed SHORT = trip("short", "WEEKDAY", "a 10:05", "b 10:20");

    /** Delay and cancellation of a line: the first row of the table. */
    @ParameterizedTest
    @EnumSource(names = {"DELAY", "CANCELLATION"})
    void lineDelayOrCancellation(ChangeType type) {
        Disruption disruption = ofLine(type, "l1", "2026-12-03T10:00:00Z", "2026-12-03T11:00:00Z");

        assertMatch(disruption, LINE, STOP_A, STOP_B, STOP_C, TRIP, SHORT);
        assertNoMatch(disruption, line("l2", "b", "e"), STOP_E, ofOtherLine());
    }

    /** A delay of a line selects trips by their departure from the first stop only. */
    @ParameterizedTest
    @EnumSource(names = {"DELAY", "CANCELLATION"})
    void lineDelayOrCancellationTakesTheDepartureOfTheTrip(ChangeType type) {
        assertNoMatch(ofLine(type, "l1", "2026-12-03T10:01:00Z", "2026-12-03T10:31:00Z"), TRIP);
        assertMatch(ofLine(type, "l1", "2026-12-03T10:01:00Z", "2026-12-03T10:31:00Z"), SHORT, LINE, STOP_A);
        assertNoMatch(ofLine(type, "l1", "2026-12-03T06:00:00Z", "2026-12-03T10:00:00Z"), TRIP, SHORT);
    }

    /** The period does not matter to lines and stops (A-06). */
    @ParameterizedTest
    @EnumSource(value = ChangeType.class)
    void lineAndStopSubscriptionsIgnoreTheHours(ChangeType type) {
        Disruption disruption = new Disruption(UUID.randomUUID(), type,
                type == ChangeType.STOP ? Scope.STOP : Scope.LINE, type == ChangeType.STOP ? null : "l1", null, null,
                null, type == ChangeType.STOP || type == ChangeType.DIVERSION ? List.of("a") : List.of(),
                Instant.parse("2026-12-03T03:00:00Z"), Instant.parse("2026-12-03T04:00:00Z"), null, null);

        assertMatch(disruption, LINE, STOP_A);
        assertNoMatch(disruption, TRIP, SHORT);
    }

    @ParameterizedTest
    @EnumSource(names = {"DELAY", "CANCELLATION"})
    void tripDelayOrCancellation(ChangeType type) {
        Disruption disruption = ofTrip(type, "l1", "t1");

        assertMatch(disruption, LINE, STOP_A, STOP_B, STOP_C, TRIP);
        assertNoMatch(disruption, SHORT, STOP_E, line("l2", "b", "e"), ofOtherLine());
    }

    /** C-13: a stop at which the trip does not call is not told, although the line of the trip serves it. */
    @ParameterizedTest
    @EnumSource(names = {"DELAY", "CANCELLATION"})
    void stopIsNotToldOfAShortTripThatDoesNotCallThere(ChangeType type) {
        assertMatch(ofTrip(type, "l1", "short"), LINE, STOP_A, STOP_B, SHORT);
        assertNoMatch(ofTrip(type, "l1", "short"), STOP_C, TRIP);
    }

    @Test
    void lineDiversion() {
        Disruption disruption =
                ofLine(ChangeType.DIVERSION, "l1", "2026-12-03T10:15:00Z", "2026-12-03T10:16:00Z", "b");

        assertMatch(disruption, LINE, STOP_B, TRIP);
        assertNoMatch(disruption, STOP_A, STOP_C, STOP_E, SHORT, line("l2", "b", "e"), ofOtherLine());
    }

    @Test
    void lineDiversionOfSeveralStops() {
        Disruption disruption =
                ofLine(ChangeType.DIVERSION, "l1", "2026-12-03T10:20:00Z", "2026-12-03T10:40:00Z", "c", "b");

        assertMatch(disruption, LINE, STOP_B, STOP_C, TRIP, SHORT);
        assertNoMatch(disruption, STOP_A, STOP_E);
    }

    /** A line that shares the stop is not diverted (A-08). */
    @Test
    void lineDiversionTellsAStopOnlyWhenTheLineServesIt() {
        assertMatch(ofLine(ChangeType.DIVERSION, "l2", "2026-12-03T10:00:00Z", "2026-12-03T11:00:00Z", "b"), STOP_B);
        assertNoMatch(ofLine(ChangeType.DIVERSION, "l2", "2026-12-03T10:00:00Z", "2026-12-03T11:00:00Z", "a", "b"),
                STOP_A, LINE, TRIP, SHORT);
    }

    @Test
    void tripDiversion() {
        Disruption disruption = ofTrip(ChangeType.DIVERSION, "l1", "t1", "c");

        assertMatch(disruption, LINE, STOP_C, TRIP);
        assertNoMatch(disruption, STOP_A, STOP_B, STOP_E, SHORT, line("l2", "b", "e"));
    }

    @Test
    void stopDisruption() {
        Disruption disruption = ofStop("b", "2026-12-03T10:15:00Z", "2026-12-03T10:20:00Z");

        assertMatch(disruption, LINE, line("l2", "b", "e"), STOP_B, TRIP);
        assertNoMatch(disruption, STOP_A, STOP_E, SHORT, line("l3", "x"), ofOtherLine());
    }

    @Test
    void stopDisruptionAtAStopWhereTheTripDoesNotCall() {
        assertNoMatch(ofStop("c", "2026-12-03T00:00:00Z", "2026-12-04T00:00:00Z"), SHORT);
        assertMatch(ofStop("c", "2026-12-03T00:00:00Z", "2026-12-04T00:00:00Z"), TRIP, LINE);
    }

    /** The period starts at its first instant and ends before its last (departure at 10:00, call at b at 10:15). */
    @ParameterizedTest
    @CsvSource({
        "2026-12-03T10:00:00Z, 2026-12-03T10:00:01Z, true", "2026-12-03T09:59:59Z, 2026-12-03T10:00:00.000001Z, true",
        "2026-12-03T09:00:00Z, 2026-12-03T10:00:00Z, false", "2026-12-03T10:00:00.000001Z, 2026-12-03T10:14:59Z, false"
    })
    void startIsIncludedAndEndExcluded(String start, String end, boolean matches) {
        assertThat(matches(ofLine(ChangeType.DELAY, "l1", start, end), TRIP)).isEqualTo(matches);
        Instant shiftedStart = Instant.parse(start).plus(Duration.ofMinutes(15));
        Instant shiftedEnd = Instant.parse(end).plus(Duration.ofMinutes(15));
        assertThat(matches(ofLine(ChangeType.DIVERSION, "l1", shiftedStart.toString(), shiftedEnd.toString(), "b"),
                TRIP)).isEqualTo(matches);
        assertThat(matches(ofStop("b", shiftedStart.toString(), shiftedEnd.toString()), TRIP)).isEqualTo(matches);
    }

    /** The call at 00:10 belongs to the service day before: Friday's on Saturday, Saturday's never. */
    @ParameterizedTest
    @CsvSource({
        "2026-12-05T00:10:00Z, true", "2026-12-04T00:10:00Z, true", "2026-12-06T00:10:00Z, false",
        "2026-12-07T00:10:00Z, false", "2026-12-08T00:10:00Z, true", "2026-12-09T00:10:00Z, false"
    })
    void afterMidnightTheServiceDayIsTheDayBefore(String at, boolean matches) {
        Matching.Followed night = trip("night", "WEEKDAY", "a 23:50", "b 00:10+1");
        String end = Instant.parse(at).plusSeconds(60).toString();

        assertThat(matches(ofStop("b", at, end), night)).isEqualTo(matches);
        assertThat(matches(ofLine(ChangeType.DIVERSION, "l1", at, end, "b"), night)).isEqualTo(matches);
        assertThat(matches(ofLine(ChangeType.DELAY, "l1", at, end), night)).as("departed before").isFalse();
    }

    /** A period of 2026-12-01 to 2026-12-08, one day each; 1 and 8 are public holidays. */
    @ParameterizedTest
    @CsvSource({
        "2026-12-01, SUNDAY_OR_HOLIDAY", "2026-12-02, WEEKDAY", "2026-12-03, WEEKDAY", "2026-12-04, WEEKDAY",
        "2026-12-05, SATURDAY", "2026-12-06, SUNDAY_OR_HOLIDAY", "2026-12-07, WEEKDAY", "2026-12-08, SUNDAY_OR_HOLIDAY",
        "2027-03-26, SUNDAY_OR_HOLIDAY", "2027-05-27, SUNDAY_OR_HOLIDAY"
    })
    void tripRunsOnTheDaysOfItsKindOnly(LocalDate date, String kind) {
        for (String other : List.of("WEEKDAY", "SATURDAY", "SUNDAY_OR_HOLIDAY")) {
            Matching.Followed trip = trip("t", other, "a 10:00", "b 10:15");
            Disruption disruption =
                    ofLine(ChangeType.DELAY, "l1", date + "T00:30:00Z", date + "T22:30:00Z");
            assertThat(matches(disruption, trip)).as(other).isEqualTo(other.equals(kind));
        }
    }

    /** Summer time is UTC+1: the departure at 10:00 is 09:00 UTC. */
    @Test
    void summerTime() {
        assertMatch(ofLine(ChangeType.DELAY, "l1", "2026-07-02T09:00:00Z", "2026-07-02T09:01:00Z"), TRIP);
        assertNoMatch(ofLine(ChangeType.DELAY, "l1", "2026-07-02T10:00:00Z", "2026-07-02T10:01:00Z"), TRIP);
    }

    /** 2027-03-28 at 01:00 becomes 02:00: 01:30 is moved forward to 02:30 local, 01:30 UTC. */
    @ParameterizedTest
    @CsvSource({"2027-03-28T01:30:00Z, true", "2027-03-28T00:30:00Z, false", "2027-03-28T02:30:00Z, false"})
    void timeThatTheClockSkipsIsMovedForward(String at, boolean matches) {
        Matching.Followed trip = trip("t", "SUNDAY_OR_HOLIDAY", "a 01:30");
        assertThat(matches(ofLine(ChangeType.DELAY, "l1", at, Instant.parse(at).plusSeconds(60).toString()), trip))
                .isEqualTo(matches);
    }

    /** 2026-10-25 at 02:00 becomes 01:00: 01:30 happens at 00:30 UTC and again at 01:30 UTC; the first counts. */
    @ParameterizedTest
    @CsvSource({"2026-10-25T00:30:00Z, true", "2026-10-25T01:30:00Z, false"})
    void timeThatHappensTwiceIsTheFirst(String at, boolean matches) {
        Matching.Followed trip = trip("t", "SUNDAY_OR_HOLIDAY", "a 01:30");
        assertThat(matches(ofLine(ChangeType.DELAY, "l1", at, Instant.parse(at).plusSeconds(60).toString()), trip))
                .isEqualTo(matches);
    }

    /** The period may end on a local day later than the UTC one: 23:30 UTC in summer is 00:30 of the next day. */
    @Test
    void daysOfThePeriodAreThoseOfLisbon() {
        Matching.Followed trip = trip("t", "WEEKDAY", "a 00:30");
        assertMatch(ofLine(ChangeType.DELAY, "l1", "2026-07-01T23:30:00Z", "2026-07-01T23:31:00Z"), trip);
    }

    /** Both directions of a line are covered (A-08): the direction of the trip is not looked at. */
    @Test
    void bothDirections() {
        Matching.Followed back = tripOf("l1", "back", "return", "WEEKDAY", "c 10:00", "b 10:15", "a 10:30");
        assertMatch(ofLine(ChangeType.DELAY, "l1", "2026-12-03T10:00:00Z", "2026-12-03T11:00:00Z"), TRIP, back);
        assertMatch(ofLine(ChangeType.DIVERSION, "l1", "2026-12-03T10:15:00Z", "2026-12-03T10:16:00Z", "b"),
                TRIP, back);
    }

    /** A trip that calls twice at a stop: either call is enough. */
    @Test
    void secondCallAtTheSameStop() {
        Matching.Followed loop = trip("loop", "WEEKDAY", "a 10:00", "b 10:15", "a 10:40");
        assertMatch(ofStop("a", "2026-12-03T10:40:00Z", "2026-12-03T10:41:00Z"), loop);
    }

    @ParameterizedTest
    @CsvSource({"DELAY", "CANCELLATION", "DIVERSION", "STOP"})
    void unknownIdentifiersMatchNobody(ChangeType type) {
        String from = "2026-12-03T00:00:00Z";
        String to = "2026-12-04T00:00:00Z";
        List<Disruption> unknown = new ArrayList<>();
        if (type == ChangeType.STOP) {
            unknown.add(ofStop("gone", from, to));
        } else {
            String[] stops = type == ChangeType.DIVERSION ? new String[] {"gone"} : new String[0];
            unknown.add(ofLine(type, "gone", from, to, stops));
            unknown.add(ofTrip(type, "gone", "gone", stops));
        }
        for (Disruption disruption : unknown) {
            assertNoMatch(disruption, LINE, STOP_A, STOP_B, STOP_C, TRIP, SHORT, STOP_E);
        }
    }

    /** FR-027: what the copy says decides, not the identifiers of the network of today. */
    @Test
    void onlyTheCopyDecides() {
        Matching.Followed oldLine = line("l1", "a");
        Matching.Followed movedStop = stop("a", List.of("l9"));

        assertNoMatch(ofStop("b", "2026-12-03T00:00:00Z", "2026-12-04T00:00:00Z"), oldLine);
        assertNoMatch(ofLine(ChangeType.DELAY, "l1", "2026-12-03T00:00:00Z", "2026-12-04T00:00:00Z"), movedStop);
        assertNoMatch(ofTrip(ChangeType.DELAY, "l1", "t1"), movedStop);
    }

    /** The period has no maximum in 004; a trip is always found, or given up on, in at most 400 days. */
    @Test
    @Timeout(2)
    void veryLongPeriodsEndQuickly() {
        String from = "2026-12-03T00:00:00Z";
        String to = "+200000-01-01T00:00:00Z";
        Matching.Followed holiday = trip("t", "SUNDAY_OR_HOLIDAY", "a 10:00");
        Matching.Followed never = trip("t", "NO_SUCH_DAY", "a 10:00", "b 10:15");

        for (int i = 0; i < 1000; i++) {
            assertMatch(ofLine(ChangeType.DELAY, "l1", from, to), TRIP, holiday);
            assertNoMatch(ofLine(ChangeType.DELAY, "l1", from, to), never);
            assertNoMatch(ofStop("z", from, to), TRIP);
        }
    }

    /** A trip without calls is not selected by anything but its own disruption. */
    @Test
    void tripWithoutCalls() {
        Matching.Followed empty = trip("t1", "WEEKDAY");
        assertNoMatch(ofLine(ChangeType.DELAY, "l1", "2026-12-03T00:00:00Z", "2026-12-04T00:00:00Z"), empty);
        assertMatch(ofTrip(ChangeType.DELAY, "l1", "t1"), empty);
    }

    /** 009 T047, FR-026: a disruption of the trip itself, on service days before, at and after the end. */
    @ParameterizedTest
    @CsvSource({"2026-12-04, true", "2026-12-03, false", "2026-12-02, false", "2027-12-03, true"})
    void tripThatEndsAndADisruptionOfIt(LocalDate endsOn, boolean matches) {
        assertThat(matches(ofTrip(ChangeType.DELAY, "l1", "t1"), ending(TRIP, endsOn))).isEqualTo(matches);
        assertThat(matches(ofTrip(ChangeType.DIVERSION, "l1", "t1", "a"), ending(TRIP, endsOn))).isEqualTo(matches);
    }

    /** The same for a disruption of the line, with and without stops, and of a stop. */
    @ParameterizedTest
    @CsvSource({
        "2026-12-04, 2026-12-03T00:00:00Z, 2026-12-04T00:00:00Z, true",
        "2026-12-03, 2026-12-03T00:00:00Z, 2026-12-04T00:00:00Z, false",
        "2026-12-02, 2026-12-03T00:00:00Z, 2026-12-04T00:00:00Z, false",
        "2026-12-04, 2026-12-03T00:00:00Z, 2026-12-05T00:00:00Z, true",
        "2026-12-04, 2026-12-04T00:00:00Z, 2026-12-31T00:00:00Z, false",
        "2026-12-07, 2026-12-04T11:00:00Z, 2026-12-31T00:00:00Z, false",
        "2026-12-08, 2026-12-04T11:00:00Z, 2026-12-31T00:00:00Z, true"
    })
    void tripThatEndsAndADisruptionOfItsLineOrStop(LocalDate endsOn, String from, String to, boolean matches) {
        Matching.Followed trip = ending(TRIP, endsOn);
        assertThat(matches(ofLine(ChangeType.DELAY, "l1", from, to), trip)).isEqualTo(matches);
        assertThat(matches(ofLine(ChangeType.DIVERSION, "l1", from, to, "a"), trip)).isEqualTo(matches);
        assertThat(matches(ofStop("a", from, to), trip)).isEqualTo(matches);
    }

    /** Run on the last day, after midnight: it is of the service day before. */
    @Test
    void tripOfTheLastDayThatRunsAfterMidnight() {
        Matching.Followed night = trip("n", "WEEKDAY", "a 23:50", "b 00:10+1");
        Disruption disruption = ofStop("b", "2026-12-04T00:00:00Z", "2026-12-04T01:00:00Z");

        assertMatch(disruption, ending(night, LocalDate.parse("2026-12-04")));
        assertNoMatch(disruption, ending(night, LocalDate.parse("2026-12-03")));
    }

    /** 009 T047, FR-025: each cell of the matching table of the timetable changes. */
    @ParameterizedTest
    @CsvSource({
        "l1, out, WEEKDAY, 2026-12-14, true, true, true",
        "l2, out, WEEKDAY, 2026-12-14, false, false, false",
        "l1, back, WEEKDAY, 2026-12-14, true, false, false",
        "l1, out, SATURDAY, 2026-12-14, true, true, false",
        "l1, out, SUNDAY_OR_HOLIDAY, 2026-12-14, true, true, false",
        "l1, out, WEEKDAY, 2026-12-15, true, true, false", // after the timetable that ends the trip
        "l1, out, WEEKDAY, 2026-12-11, true, true, false", // before the trip was subscribed
        "L1, out, WEEKDAY, 2026-12-14, false, false, false"
    })
    void timetableChange(String line, String direction, String day, LocalDate from, boolean ofLine, boolean ofStop,
            boolean ofTrip) {
        ScheduleChange change = new ScheduleChange("v1", line, direction, day, from);
        Matching.Followed stop = stopOf(new TargetCopy.Direction("l9", "back"), new TargetCopy.Direction("l1", "out"));
        Matching.Followed trip = ending(tripOf("l1", "t1", "out", "WEEKDAY", "a 10:00"), LocalDate.parse("2026-12-14"));

        assertThat(Matching.matches(change, LINE)).isEqualTo(ofLine);
        assertThat(Matching.matches(change, stop)).isEqualTo(ofStop);
        assertThat(Matching.matches(change, trip)).isEqualTo(ofTrip);
    }

    /** The line and the direction are of the same pair, not one of each. */
    @Test
    void timetableChangeOfAStopServedByOthers() {
        ScheduleChange change = new ScheduleChange("v1", "l1", "out", "WEEKDAY", LocalDate.parse("2026-12-14"));

        assertThat(Matching.matches(change, stopOf(new TargetCopy.Direction("l1", "back"),
                new TargetCopy.Direction("l2", "out")))).isFalse();
        assertThat(Matching.matches(change, stopOf())).isFalse();
    }

    /** A trip subscribed on the first day or after it does not end. */
    @Test
    void timetableChangeOfATripThatDoesNotEnd() {
        assertThat(Matching.matches(
                new ScheduleChange("v1", "l1", "outbound", "WEEKDAY", LocalDate.parse("2026-12-14")), TRIP)).isFalse();
    }

    private static Matching.Followed ending(Matching.Followed trip, LocalDate endsOn) {
        return new Matching.Followed(trip.kind(), trip.targetId(), trip.target(), endsOn);
    }

    private static Matching.Followed stopOf(TargetCopy.Direction... directions) {
        return new Matching.Followed(TargetKind.STOP, "a", new TargetCopy("a", List.of("l1"), List.of("a"), List.of(),
                new TargetCopy.Copy(Map.of(), List.of(), List.of(directions), null, null, null, null)));
    }

    private static void assertMatch(Disruption disruption, Matching.Followed... followed) {
        for (Matching.Followed one : followed) {
            assertThat(matches(disruption, one)).as(one.kind() + " " + one.targetId()).isTrue();
        }
    }

    private static void assertNoMatch(Disruption disruption, Matching.Followed... followed) {
        for (Matching.Followed one : followed) {
            assertThat(matches(disruption, one)).as(one.kind() + " " + one.targetId()).isFalse();
        }
    }

    private static boolean matches(Disruption disruption, Matching.Followed followed) {
        return Matching.matches(disruption, followed);
    }

    private static Disruption ofLine(ChangeType type, String lineId, String start, String end, String... stops) {
        return new Disruption(UUID.randomUUID(), type, Scope.LINE, lineId, null, null, null, List.of(stops),
                Instant.parse(start), Instant.parse(end), null, null);
    }

    /** The period of a trip is its own (004); it plays no part in matching. */
    private static Disruption ofTrip(ChangeType type, String lineId, String tripId, String... stops) {
        return new Disruption(UUID.randomUUID(), type, Scope.TRIP, lineId, "outbound", tripId,
                LocalDate.parse("2026-12-03"), List.of(stops), Instant.parse("2026-12-03T10:00:00Z"),
                Instant.parse("2026-12-03T10:31:00Z"), null, null);
    }

    private static Disruption ofStop(String stopId, String start, String end) {
        return new Disruption(UUID.randomUUID(), ChangeType.STOP, Scope.STOP, null, null, null, null, List.of(stopId),
                Instant.parse(start), Instant.parse(end), null, null);
    }

    private static Matching.Followed line(String id, String... stops) {
        return followed(TargetKind.LINE, id, List.of(id), List.of(stops), List.of(), null, null, null);
    }

    private static Matching.Followed stop(String id, List<String> lines, String... trips) {
        return followed(TargetKind.STOP, id, lines, List.of(id), List.of(trips), null, null, null);
    }

    /** Calls as "stop time", with "+1" after midnight. */
    private static Matching.Followed trip(String id, String day, String... calls) {
        return tripOf("l1", id, "outbound", day, calls);
    }

    private static Matching.Followed ofOtherLine() {
        return tripOf("l2", "t2", "outbound", "WEEKDAY", "e 10:00", "f 10:15");
    }

    private static Matching.Followed tripOf(String line, String id, String directionId, String day,
            String... calls) {
        List<TargetCopy.Call> copied = new ArrayList<>();
        for (String call : calls) {
            String[] parts = call.split("[ +]");
            copied.add(new TargetCopy.Call(parts[0], parts[1], parts.length == 3 ? Integer.parseInt(parts[2]) : 0));
        }
        return followed(TargetKind.TRIP, id, List.of(line),
                copied.stream().map(TargetCopy.Call::stopId).distinct().toList(), List.of(), directionId, day, copied);
    }

    private static Matching.Followed followed(TargetKind kind, String id, List<String> lines, List<String> stops,
            List<String> trips, String directionId, String day, List<TargetCopy.Call> calls) {
        return new Matching.Followed(kind, id, new TargetCopy(kind + " " + id, lines, stops, trips,
                new TargetCopy.Copy(Map.of(), List.of(), null, lines.getFirst(), directionId, day, calls)));
    }
}
