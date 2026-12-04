package metro.core.timetable;

import static metro.core.timetable.MaintenanceTestSupport.MONDAY;
import static metro.core.timetable.MaintenanceTestSupport.sequence;
import static metro.core.timetable.MaintenanceTestSupport.timetable;
import static metro.core.timetable.MaintenanceTestSupport.typed;
import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import metro.core.orderedstops.JdbcDirectionalNetworkRepository;
import metro.core.timetable.MaintenanceTestSupport.Network;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;

/** 009 T040 (003 T023): staff changes at once lose nothing of each other (009 research P-12, C-17). PostgreSQL. */
class MaintenanceConcurrencyTest {

    private static MaintenanceTestSupport support;

    private Network net;

    @BeforeAll
    static void start() {
        support = new MaintenanceTestSupport();
    }

    @AfterAll
    static void stop() {
        support.close();
    }

    @BeforeEach
    void newNetwork() {
        net = support.network();
    }

    @RepeatedTest(5)
    void timetableSavedDuringAStopChangeKeepsItsTrips() throws Exception {
        support.interleaved(() -> change(net.lineA(), "1", "2", "extra", "3", "4"),
                () -> save(net.lineA(), "1", "2", "3", "4"));

        assertThat(support.times(saved(net.lineA())))
                .containsExactly("1:1@07:00", "2:2@07:10", "4:3@07:20", "5:4@07:30");
        assertThat(support.stops(net.lineA())).containsExactly("1", "2", "extra", "3", "4");
    }

    @RepeatedTest(5)
    void stopChangeDuringATimetableSaveMovesItsTrips() throws Exception {
        support.interleaved(() -> save(net.lineA(), "1", "2", "3", "4"),
                () -> change(net.lineA(), "1", "2", "extra", "3", "4"));

        assertThat(support.times(saved(net.lineA())))
                .containsExactly("1:1@07:00", "2:2@07:10", "4:3@07:20", "5:4@07:30");
        assertThat(support.stops(net.lineA())).containsExactly("1", "2", "extra", "3", "4");
    }

    @RepeatedTest(5)
    void twoStopChangesKeepTheTimesOfBoth() throws Exception {
        support.interleaved(() -> type(net.lineA(), 1, "08:12"), () -> type(net.lineA(), 2, "09:13"));

        assertThat(support.times(net.lineA() + "-now-1"))
                .containsExactly("1:1@08:00", "2:2@08:12", "3:3@08:20", "4:4@08:30");
        assertThat(support.times(net.lineA() + "-now-2"))
                .containsExactly("1:1@09:00", "2:2@09:13", "3:3@09:20", "4:4@09:30");
    }

    @RepeatedTest(5)
    void timetableOfADirectionThatAnotherLinesChangeReachesKeepsItsTrips() throws Exception {
        support.interleaved(() -> change(net.lineA(), "1", "2", "4"), () -> save(net.lineB(), "1", "2", "4"));

        assertThat(support.times(saved(net.lineB()))).containsExactly("1:1@07:00", "2:2@07:10", "3:4@07:20");
        assertThat(support.stops(net.lineB())).containsExactly("1", "2", "4");
    }

    @RepeatedTest(5)
    void changeThatReachesADirectionWhoseTimetableIsBeingSavedMovesItsTrips() throws Exception {
        support.interleaved(() -> save(net.lineB(), "1", "2", "4"), () -> change(net.lineA(), "1", "2", "4"));

        assertThat(support.times(saved(net.lineB()))).containsExactly("1:1@07:00", "2:2@07:10", "3:4@07:20");
        assertThat(support.stops(net.lineB())).containsExactly("1", "2", "4");
    }

    @RepeatedTest(5)
    void changeThatReachesADirectionBeingChangedKeepsItsTimes() throws Exception {
        support.interleaved(() -> change(net.lineA(), "1", "2", "4"), () -> type(net.lineB(), 1, "08:12"));

        assertThat(support.times(net.lineB() + "-now-1")).contains("2:2@08:12");
        assertThat(support.times(net.lineB() + "-now-2")).contains("2:2@09:10");
    }

    /** Nothing is held here: what the threads meet is what they meet. No change may fail, such as in a deadlock. */
    @RepeatedTest(5)
    void changesOfTwoLinesThatReachEachOtherAllSucceed() throws Exception {
        List<Callable<?>> changes = new ArrayList<>();
        for (int week = 0; week < 5; week++) {
            int weeks = week;
            for (String line : List.of(net.lineA(), net.lineB())) {
                changes.add(() -> support.service.replaceTimetable(line, "out", "WEEKDAY",
                        timetable(net, MONDAY.plusWeeks(weeks), "1", "4")));
            }
            changes.add(() -> change(net.lineA(), "1", "2", "4"));
            changes.add(() -> change(net.lineB(), "1", "3", "4"));
        }
        CountDownLatch go = new CountDownLatch(1);
        try (ExecutorService threads = Executors.newFixedThreadPool(8)) {
            List<Future<?>> calls = new ArrayList<>();
            for (Callable<?> change : changes) {
                calls.add(threads.submit(() -> {
                    go.await();
                    return change.call();
                }));
            }
            go.countDown();
            for (Future<?> call : calls) {
                call.get(60, TimeUnit.SECONDS);
            }
        }
        for (String line : List.of(net.lineA(), net.lineB())) {
            for (int week = 0; week < 5; week++) {
                assertThat(support.times("staff-" + line + "-out-weekday-" + MONDAY.plusWeeks(week) + "-trip-1"))
                        .extracting(time -> time.substring(2)).containsExactly("1@07:00", "4@07:10");
            }
        }
    }

    /** Passengers do not wait for staff. */
    @Test
    void readingDoesNotWaitForAStopChange() throws Exception {
        support.interleaved(() -> change(net.lineA(), "1", "2", "4"), () -> {
            long start = System.nanoTime();
            assertThat(new JdbcDirectionalNetworkRepository(support.jdbc).findStops(net.lineA(), "out")).hasSize(4);
            assertThat(new JdbcTimetableRepository(support.jdbc)
                    .findEffective(net.lineA(), "out", ServiceDayType.WEEKDAY, MONDAY)).isPresent();
            support.service.previewStopSequence(net.lineA(), "out", sequence(net, "1", "2", "4"));
            assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(10));
            return null;
        });
        assertThat(support.stops(net.lineA())).containsExactly("1", "2", "4");
    }

    private Object save(String line, String... stops) {
        return support.service.replaceTimetable(line, "out", "WEEKDAY", timetable(net, MONDAY, stops));
    }

    private Object change(String line, String... stops) {
        return support.service.replaceStopSequence(line, "out", sequence(net, stops));
    }

    private Object type(String line, int trip, String time) {
        return support.service.replaceStopSequence(line, "out", typed(net, line + "-now-" + trip, time));
    }

    private static String saved(String line) {
        return "staff-" + line + "-out-weekday-" + MONDAY + "-trip-1";
    }
}
