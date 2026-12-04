package metro.notification.subscriptions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import java.sql.Connection;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import metro.notification.ContainersSupport;
import metro.notification.network.Network;
import metro.notification.network.TargetCopy;
import metro.notification.network.TargetKind;
import metro.notification.security.ApiException;
import metro.notification.security.ErrorCode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/**
 * 009 T046: a subscription to a trip ends on the first service day of the next timetable, against PostgreSQL (FR-006,
 * FR-026; C-09; research P-11). Each test has its own line. 2026-12-07 is a Monday.
 */
@SpringBootTest
class TripEndTest {

    private static final Instant SUBSCRIBED = Instant.parse("2026-12-07T10:00:00Z");

    @DynamicPropertySource
    static void containers(DynamicPropertyRegistry registry) {
        ContainersSupport.register(registry);
    }

    @Autowired
    private SubscriptionService subscriptions;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private DataSource dataSource;

    @MockitoBean
    private Network network;

    @MockitoBean
    private Clock clock;

    private final UUID account = UUID.randomUUID();
    private final String line = "l-" + UUID.randomUUID();

    @BeforeEach
    void prepare() {
        at(SUBSCRIBED.toString());
        when(network.find(any(), anyString())).thenAnswer(call -> Optional.of(copy(call.getArgument(1))));
    }

    /** Midnight in Lisbon: UTC in winter, one hour ahead in summer. */
    @ParameterizedTest
    @CsvSource({
        "2026-12-07T10:00:00Z, 2026-12-14, 2026-12-13T23:59:59.999Z, 2026-12-14T00:00:00Z",
        "2026-06-01T10:00:00Z, 2026-06-08, 2026-06-07T22:59:59.999Z, 2026-06-07T23:00:00Z",
        "2026-03-20T10:00:00Z, 2026-03-29, 2026-03-28T23:59:59.999Z, 2026-03-29T00:00:00Z",
        "2026-03-20T10:00:00Z, 2026-03-30, 2026-03-29T22:59:59.999Z, 2026-03-29T23:00:00Z",
        "2026-10-20T10:00:00Z, 2026-10-25, 2026-10-24T22:59:59.999Z, 2026-10-24T23:00:00Z",
        "2026-10-20T10:00:00Z, 2026-10-26, 2026-10-25T23:59:59.999Z, 2026-10-26T00:00:00Z"
    })
    void isListedUntilTheFirstServiceDay(String subscribed, String firstDay, String last, String ended) {
        at(subscribed);
        follow(TargetKind.TRIP);
        change(firstDay);

        assertThat(listed()).isTrue();
        at(last);
        assertThat(listed()).isTrue();
        at(ended);
        assertThat(listed()).isFalse();
        assertThat(jdbc.sql("SELECT count(*) FROM subscription WHERE account_id = :a AND cancelled_at IS NULL")
                .param("a", account).query(Integer.class).single()).isEqualTo(1); // kept, and not cancelled
    }

    /** The day it was subscribed is the day in Lisbon. */
    @ParameterizedTest
    @CsvSource({"2026-12-13T23:59:59Z, true", "2026-12-14T00:00:00Z, false", "2026-12-20T10:00:00Z, false"})
    void onlyATimetableThatStartsAfterTheDayItWasSubscribedEndsIt(String subscribed, boolean ends) {
        change("2026-12-14");
        at(subscribed);
        follow(TargetKind.TRIP);

        at("2027-01-31T10:00:00Z");
        assertThat(listed()).isEqualTo(!ends);
    }

    @Test
    void inSummerTheDayItWasSubscribedIsOneHourAhead() {
        change("2026-06-08");
        at("2026-06-07T23:30:00Z"); // already the 8th in Lisbon
        follow(TargetKind.TRIP);

        at("2026-07-01T10:00:00Z");
        assertThat(listed()).isTrue();
    }

    @Test
    void linesAndStopsNeverEnd() {
        follow(TargetKind.LINE);
        follow(TargetKind.STOP);
        change("2026-12-14");

        at("2027-01-31T10:00:00Z");
        assertThat(subscriptions.active(account)).hasSize(2);
    }

    @Test
    void anotherLineDirectionOrKindOfDayDoesNotEndIt() {
        follow(TargetKind.TRIP);
        change("another", "out", "WEEKDAY", "2026-12-14");
        change(line, "back", "WEEKDAY", "2026-12-14");
        change(line, "out", "SATURDAY", "2026-12-14");

        at("2027-01-31T10:00:00Z");
        assertThat(listed()).isTrue();
    }

    /** Whatever the order in which they are announced, the first of them counts. */
    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void theEarliestOfTwoChangesEndsIt(boolean earliestFirst) {
        follow(TargetKind.TRIP);
        change(earliestFirst ? "2026-12-10" : "2026-12-20");
        change(earliestFirst ? "2026-12-20" : "2026-12-10");

        at("2026-12-09T23:59:59Z");
        assertThat(listed()).isTrue();
        at("2026-12-10T00:00:00Z");
        assertThat(listed()).isFalse();
    }

    /** Saved for an earlier day than one that was announced before: its trips end with that one. */
    @Test
    void aTripOfTheEarlierTimetableEndsWithTheOneAnnouncedBefore() {
        change("2026-12-20");
        change("2026-12-10");
        at("2026-12-12T10:00:00Z");
        follow(TargetKind.TRIP);

        at("2026-12-19T23:59:59Z");
        assertThat(listed()).isTrue();
        at("2026-12-20T00:00:00Z");
        assertThat(listed()).isFalse();
    }

    @Test
    void endedIsNotReturnedAndAnUnknownTripIsNotFound() {
        follow(TargetKind.TRIP);
        change("2026-12-14");
        at("2026-12-14T10:00:00Z");
        when(network.find(any(), anyString())).thenReturn(Optional.empty());

        assertThatThrownBy(() -> subscriptions.subscribe(account, TargetKind.TRIP, "t1"))
                .isInstanceOfSatisfying(ApiException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.TARGET_NOT_FOUND));
        assertThat(rows()).isEqualTo(1);
    }

    /** Still offered by core: a new row, and the ended one is closed, not deleted. */
    @Test
    void endedCanBeSubscribedAgain() {
        follow(TargetKind.TRIP);
        change("2026-12-14");
        at("2026-12-14T10:00:00Z");

        assertThat(subscriptions.subscribe(account, TargetKind.TRIP, "t1").created()).isTrue();
        assertThat(subscriptions.subscribe(account, TargetKind.TRIP, "t1").created()).isFalse();
        assertThat(subscriptions.active(account)).singleElement().extracting(Subscription::createdAt)
                .isEqualTo(Instant.parse("2026-12-14T10:00:00Z"));
        assertThat(rows()).isEqualTo(2);
    }

    @Test
    void activeOneIsNotClosedBySubscribingAgain() {
        follow(TargetKind.TRIP);
        change("2026-12-14");
        at("2026-12-13T10:00:00Z");

        assertThat(subscriptions.subscribe(account, TargetKind.TRIP, "t1").created()).isFalse();
        assertThat(rows()).isEqualTo(1);
    }

    @RepeatedTest(5)
    void endedSubscribedAgainTenTimesAtOnce() throws Exception {
        follow(TargetKind.TRIP);
        change("2026-12-14");
        at("2026-12-14T10:00:00Z");
        CyclicBarrier start = new CyclicBarrier(10);
        List<Callable<Boolean>> calls = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            calls.add(() -> {
                start.await();
                return subscriptions.subscribe(account, TargetKind.TRIP, "t1").created();
            });
        }
        List<Boolean> created = new ArrayList<>();
        try (ExecutorService threads = Executors.newFixedThreadPool(10)) {
            for (Future<Boolean> result : threads.invokeAll(calls)) {
                created.add(result.get());
            }
        }

        assertThat(created).filteredOn(Boolean::booleanValue).hasSize(1);
        assertThat(rows()).isEqualTo(2);
        assertThat(jdbc.sql("SELECT count(*) FROM subscription WHERE account_id = :a AND cancelled_at IS NULL")
                .param("a", account).query(Integer.class).single()).isEqualTo(1);
    }

    /** Interleaved: the passenger's other request is cancelling the ended row, uncommitted, meanwhile. */
    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void endedRowHeldByAnotherTransaction(boolean commits) throws Exception {
        follow(TargetKind.TRIP);
        change("2026-12-14");
        at("2026-12-14T10:00:00Z");
        try (ExecutorService thread = Executors.newSingleThreadExecutor();
                Connection other = dataSource.getConnection()) {
            other.setAutoCommit(false);
            try (var cancel = other.prepareStatement(
                    "UPDATE subscription SET cancelled_at = '2026-12-14T09:00:00Z' WHERE account_id = ?")) {
                cancel.setObject(1, account);
                cancel.executeUpdate();
            }
            Future<Boolean> again =
                    thread.submit(() -> subscriptions.subscribe(account, TargetKind.TRIP, "t1").created());
            await().atMost(Duration.ofSeconds(10)).until(() -> jdbc.sql("""
                            SELECT count(*) FROM pg_stat_activity WHERE datname = current_database()
                                AND wait_event_type = 'Lock' AND query LIKE '%UPDATE subscription%'
                            """).query(Integer.class).single() > 0);
            if (commits) {
                other.commit();
            } else {
                other.rollback();
            }
            assertThat(again.get(10, TimeUnit.SECONDS)).isTrue();
            other.setAutoCommit(true);
        }
        assertThat(rows()).isEqualTo(2);
        String ended = commits ? "2026-12-14T09:00:00Z" : "2026-12-14T10:00:00Z"; // the first end is kept
        assertThat(jdbc.sql("SELECT count(*) FROM subscription WHERE account_id = :a AND cancelled_at = :at")
                .param("a", account).param("at", java.sql.Timestamp.from(Instant.parse(ended)))
                .query(Integer.class).single()).isEqualTo(1);
    }

    @Test
    void cancelledBeforeItEndsStaysCancelled() {
        follow(TargetKind.TRIP);
        subscriptions.cancel(account, TargetKind.TRIP, "t1");
        change("2026-12-14");

        assertThat(listed()).isFalse();
        at("2026-12-14T10:00:00Z");
        subscriptions.cancel(account, TargetKind.TRIP, "t1");
        assertThat(subscriptions.subscribe(account, TargetKind.TRIP, "t1").created()).isTrue();
        assertThat(jdbc.sql("SELECT count(*) FROM subscription WHERE account_id = :a AND cancelled_at = :at")
                .param("a", account).param("at", java.sql.Timestamp.from(SUBSCRIBED))
                .query(Integer.class).single()).isEqualTo(1);
    }

    private void at(String instant) {
        when(clock.instant()).thenReturn(Instant.parse(instant));
    }

    private void follow(TargetKind kind) {
        assertThat(subscriptions.subscribe(account, kind, "t1").created()).isTrue();
    }

    private boolean listed() {
        return !subscriptions.active(account).isEmpty();
    }

    private int rows() {
        return jdbc.sql("SELECT count(*) FROM subscription WHERE account_id = :a").param("a", account)
                .query(Integer.class).single();
    }

    private void change(String firstDay) {
        change(line, "out", "WEEKDAY", firstDay);
    }

    private void change(String ofLine, String direction, String dayType, String firstDay) {
        UUID id = UUID.randomUUID();
        jdbc.sql("INSERT INTO processed_change (change_id, event_id, processed_at) VALUES (:id, :id, now())")
                .param("id", id).update();
        jdbc.sql("""
                        INSERT INTO schedule_change (change_id, timetable_version_id, line_id, direction_id,
                            service_day_type, effective_from)
                        VALUES (:id, :version, :line, :direction, :dayType, :firstDay)
                        """)
                .param("id", id).param("version", id.toString()).param("line", ofLine)
                .param("direction", direction).param("dayType", dayType)
                .param("firstDay", LocalDate.parse(firstDay)).update();
    }

    private TargetCopy copy(String id) {
        return new TargetCopy("Name of " + id, List.of(line), List.of("s1"), List.of(), new TargetCopy.Copy(
                Map.of(line, "Line"), List.of(), null, line, "out", "WEEKDAY",
                List.of(new TargetCopy.Call("s1", "08:00", 0))));
    }
}
