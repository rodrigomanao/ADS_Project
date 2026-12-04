package metro.notification.network;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.json.JsonMapper;

/** 009 T008: what is copied of core's network when a passenger subscribes (data-model.md; research P-03). */
class CoreNetworkTest {

    private static final Duration CALL = Duration.ofSeconds(2);
    private static final Duration TOTAL = Duration.ofSeconds(4);
    private static final Duration KEEP = Duration.ofMinutes(10);

    private final MovableClock clock = new MovableClock();
    private FakeCore core;
    private CoreNetwork network;

    @BeforeEach
    void start() throws IOException {
        core = new FakeCore();
        network = network(core.url());
    }

    @AfterEach
    void stop() {
        core.close();
    }

    @Test
    void copiesALine() {
        TargetCopy line = network.find(TargetKind.LINE, "l1").orElseThrow();

        assertThat(line.label()).isEqualTo("República – Serpins");
        assertThat(line.lineIds()).containsExactly("l1");
        assertThat(line.stopIds()).containsExactlyInAnyOrder("re", "me", "se", "x1");
        assertThat(line.tripIds()).isEmpty();
        assertThat(line.copy().names()).containsEntry("l1", "República – Serpins").containsEntry("x1", "Only back")
                .containsEntry("me", "Mercado").doesNotContainKey("cb");
        assertThat(line.copy().directionNames()).containsExactlyInAnyOrder(
                new TargetCopy.DirectionName("l1", "out", "República → Serpins"),
                new TargetCopy.DirectionName("l1", "ret", "Serpins → República"));
        assertThat(core.asked()).noneMatch(path -> path.contains("timetables"));
    }

    @Test
    void copiesAStopWithTheLinesThatServeItAndTheTripsThatCallAtIt() {
        TargetCopy stop = network.find(TargetKind.STOP, "se").orElseThrow();

        assertThat(stop.label()).isEqualTo("Serpins");
        assertThat(stop.lineIds()).containsExactly("l1");
        assertThat(stop.stopIds()).containsExactly("se");
        assertThat(stop.tripIds()).containsExactlyInAnyOrder("full", "night");
        assertThat(stop.copy().directions()).containsExactlyInAnyOrder(
                new TargetCopy.Direction("l1", "out"), new TargetCopy.Direction("l1", "ret"));
        assertThat(stop.copy().names()).containsEntry("se", "Serpins").containsEntry("l1", "República – Serpins");
    }

    @Test
    void aStopOfTwoLinesHasBothAndTheShortTripsThatCallThere() {
        TargetCopy stop = network.find(TargetKind.STOP, "me").orElseThrow();

        assertThat(stop.lineIds()).containsExactlyInAnyOrder("l1", "l2");
        assertThat(stop.tripIds()).containsExactlyInAnyOrder("full", "short", "late");
        assertThat(stop.copy().directions()).containsExactlyInAnyOrder(
                new TargetCopy.Direction("l1", "out"), new TargetCopy.Direction("l2", "out"));
        assertThat(stop.copy().directionNames()).hasSize(3);
    }

    @Test
    void copiesATripThatServesPartOfItsLine() {
        TargetCopy trip = network.find(TargetKind.TRIP, "short").orElseThrow();

        assertThat(trip.label()).isEqualTo("09:00 República → Mercado, weekdays (República – Serpins)");
        assertThat(trip.lineIds()).containsExactly("l1");
        assertThat(trip.stopIds()).containsExactly("re", "me");
        assertThat(trip.tripIds()).isEmpty();
        assertThat(trip.copy().lineId()).isEqualTo("l1");
        assertThat(trip.copy().directionId()).isEqualTo("out");
        assertThat(trip.copy().serviceDayType()).isEqualTo("WEEKDAY");
        assertThat(trip.copy().calls()).containsExactly(
                new TargetCopy.Call("re", "09:00", 0), new TargetCopy.Call("me", "09:10", 0));
        assertThat(trip.copy().names()).containsEntry("se", "Serpins").containsEntry("l1", "República – Serpins");
    }

    @Test
    void copiesATripAfterMidnight() {
        TargetCopy night = network.find(TargetKind.TRIP, "night").orElseThrow();
        TargetCopy late = network.find(TargetKind.TRIP, "late").orElseThrow();

        assertThat(night.label()).isEqualTo("23:50 Serpins → República, Saturdays (República – Serpins)");
        assertThat(night.copy().calls()).containsExactly(
                new TargetCopy.Call("se", "23:50", 0), new TargetCopy.Call("re", "00:20", 1));
        assertThat(late.label())
                .isEqualTo("00:15 (next day) Coimbra-B → Mercado, Sundays and holidays (Coimbra-B – Mercado)");
    }

    @Test
    void boundsALongLabel() {
        core.body("/api/v2/lines", FakeCore.LINES.replace("República – Serpins", "x".repeat(600)));

        assertThat(network.find(TargetKind.LINE, "l1").orElseThrow().label()).hasSize(500);
    }

    @ParameterizedTest
    @EnumSource(TargetKind.class)
    void anUnknownTargetIsEmpty(TargetKind kind) {
        assertThat(network.find(kind, "nothing")).isEmpty();
        assertThat(network.find(kind, "../lines?x=1&y")).isEmpty();
        assertThat(network.find(kind, "x".repeat(10_000))).isEmpty();
        assertThat(core.asked()).noneMatch(path -> path.contains("nothing") || path.contains("xxx"));
    }

    @ParameterizedTest
    @ValueSource(ints = {301, 400, 404, 500, 503})
    void aFailingCoreIsUnavailableAndTheFailureIsNotKept(int status) {
        core.status(status);
        for (TargetKind kind : TargetKind.values()) {
            assertUnavailable(kind);
        }
        core.status(200);
        assertThat(network.find(TargetKind.LINE, "l1")).isPresent();
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "", "nonsense", "{}", "[{}]", "[{\"lineId\":\"l1\",\"designation\":\"\",\"directions\":[]}]",
        "[{\"lineId\":1,\"designation\":\"a\",\"directions\":[]}]", "[{\"lineId\":\"l1\",\"designation\":\"a\"}]",
        "null", "[null]"})
    void malformedLinesAreUnavailableAndNotKept(String body) {
        core.body("/api/v2/lines", body);
        assertUnavailable(TargetKind.LINE);
        core.body("/api/v2/lines", FakeCore.LINES);
        assertThat(network.find(TargetKind.LINE, "l1")).isPresent();
    }

    @ParameterizedTest
    @ValueSource(strings = {"{'tripId':'t'}", "{'tripId':'t','stops':[{'stopId':'re'}]}",
        "{'tripId':'t','stops':[{'stopId':'re','name':'a','scheduledTime':'25:00','dayOffset':0}]}",
        "{'tripId':'t','stops':[{'stopId':'re','name':'a','scheduledTime':'8:00','dayOffset':0}]}",
        "{'tripId':'t','stops':[{'stopId':'re','name':'a','scheduledTime':'08:00','dayOffset':-1}]}",
        "{'tripId':'t','stops':[{'stopId':'re','name':'a','scheduledTime':'08:00','dayOffset':'0'}]}"})
    void malformedTimetablesAreUnavailable(String trip) {
        core.timetable("l1", "out", "WEEKDAY", trip.replace('\'', '"'));
        assertUnavailable(TargetKind.TRIP);
        assertUnavailable(TargetKind.STOP);
        assertThat(network.find(TargetKind.LINE, "l1")).isPresent();
    }

    @Test
    void malformedOrMissingStopsAreUnavailable() {
        core.body("/api/v2/lines/l1/stops?directionId=ret", "{\"stops\":[{\"stopId\":\"re\"}]}");
        assertUnavailable(TargetKind.LINE);
        core.remove("/api/v2/lines/l1/stops?directionId=ret");
        assertUnavailable(TargetKind.LINE);
    }

    @Test
    void aTripWithoutStopsIsNotATarget() {
        core.timetable("l1", "out", "WEEKDAY", "{\"tripId\":\"empty\",\"stops\":[]}");
        assertThat(network.find(TargetKind.TRIP, "empty")).isEmpty();
    }

    @Test
    void aRefusedConnectionIsUnavailable() {
        network = network("http://127.0.0.1:1");
        assertUnavailable(TargetKind.LINE);
    }

    @Test
    void aSlowCallIsUnavailableAfterItsTwoSeconds() {
        core.delay(10_000);
        Duration taken = timeUnavailable(TargetKind.LINE);

        assertThat(taken).isBetween(Duration.ofMillis(1500), Duration.ofMillis(3500));
    }

    @Test
    void severalSlowCallsStopAtFourSecondsInAll() {
        // Three steps of 1.6 s are within the limit of each call, but not within the limit of all.
        core.delay(1600);
        Duration taken = timeUnavailable(TargetKind.STOP);

        assertThat(taken).isBetween(Duration.ofMillis(3500), Duration.ofMillis(4800));
    }

    @Test
    void asksInParallel() {
        core.delay(300);
        network.find(TargetKind.TRIP, "full").orElseThrow();

        assertThat(core.mostAtOnce()).isGreaterThanOrEqualTo(5);
    }

    @Test
    void keepsAnswersForTenMinutes() {
        network.find(TargetKind.TRIP, "full");
        int first = core.asked().size();
        clock.move(Duration.ofMinutes(10).minusSeconds(1));
        network.find(TargetKind.TRIP, "short");
        assertThat(core.asked()).hasSize(first);

        clock.move(Duration.ofSeconds(1));
        network.find(TargetKind.TRIP, "full");
        assertThat(core.asked()).hasSize(2 * first);
    }

    /** Core answers by its own day, in Lisbon: after midnight another timetable may be the current one (009 P-11). */
    @Test
    void doesNotUseAnAnswerOnAnotherDayInLisbon() {
        for (String midnight : new String[] {"2026-12-04T00:00:00Z", "2027-06-04T23:00:00Z"}) {
            clock.move(Duration.between(clock.instant(), Instant.parse(midnight).minusSeconds(60)));
            network.find(TargetKind.TRIP, "full");
            int asked = core.asked().size();
            clock.move(Duration.ofSeconds(59));
            network.find(TargetKind.TRIP, "full");
            assertThat(core.asked()).hasSize(asked);

            clock.move(Duration.ofSeconds(1));
            network.find(TargetKind.TRIP, "full");
            assertThat(core.asked()).hasSizeGreaterThan(asked);
        }
    }

    @Test
    void askingTheSameTenTimesAtOnceAsksCoreOnce() throws Exception {
        core.delay(200);
        List<Future<?>> results = new ArrayList<>();
        try (ExecutorService threads = Executors.newFixedThreadPool(10)) {
            for (int i = 0; i < 10; i++) {
                results.add(threads.submit(() -> network.find(TargetKind.TRIP, "full").orElseThrow()));
            }
        }
        for (Future<?> result : results) {
            result.get();
        }
        assertThat(core.asked()).doesNotHaveDuplicates();
    }

    private Duration timeUnavailable(TargetKind kind) {
        long start = System.nanoTime();
        assertUnavailable(kind);
        return Duration.ofNanos(System.nanoTime() - start);
    }

    private void assertUnavailable(TargetKind kind) {
        assertThatThrownBy(() -> network.find(kind, kind == TargetKind.LINE ? "l1" : "re"))
                .isInstanceOf(NetworkUnavailableException.class);
    }

    private CoreNetwork network(String url) {
        return new CoreNetwork(url, CALL, TOTAL, KEEP, JsonMapper.shared(), clock);
    }

    /** A clock moved by the test. */
    private static final class MovableClock extends Clock {

        private Instant now = Instant.parse("2026-12-03T10:00:00Z");

        void move(Duration by) {
            now = now.plus(by);
        }

        @Override
        public Instant instant() {
            return now;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }
    }
}
