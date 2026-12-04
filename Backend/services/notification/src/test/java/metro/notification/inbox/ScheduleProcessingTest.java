package metro.notification.inbox;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doCallRealMethod;
import static org.mockito.Mockito.when;

import java.sql.Connection;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import javax.sql.DataSource;
import metro.notification.ContainersSupport;
import metro.notification.inbox.Disruption.Scope;
import metro.notification.network.Network;
import metro.notification.network.TargetCopy;
import metro.notification.network.TargetKind;
import metro.notification.subscriptions.ChangeType;
import metro.notification.subscriptions.PreferenceRepository;
import metro.notification.subscriptions.Subscription;
import metro.notification.subscriptions.SubscriptionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * 009 T048: one timetable change, one notification for each affected passenger, against PostgreSQL (FR-008, FR-011 to
 * FR-013, FR-024 to FR-026; SC-002; research P-05, P-11). Each test has its own line. 2026-12-14 is a Monday.
 */
@SpringBootTest
class ScheduleProcessingTest {

    private static final Instant NOW = Instant.parse("2026-12-07T09:41:00.123456Z");
    private static final String FIRST_DAY = "2026-12-14";

    @DynamicPropertySource
    static void containers(DynamicPropertyRegistry registry) {
        ContainersSupport.register(registry);
    }

    @Autowired
    private ScheduleProcessing processing;

    @Autowired
    private Processing disruptions;

    @Autowired
    private SubscriptionRepository subscriptions;

    @Autowired
    private PreferenceRepository preferences;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private DataSource dataSource;

    @Autowired
    private TransactionTemplate transaction;

    @Autowired
    private JsonMapper json;

    @MockitoSpyBean
    private InboxRepository inbox;

    @MockitoBean
    private Network network;

    @MockitoBean
    private Clock clock;

    private final String line = "l-" + UUID.randomUUID();
    private final UUID passenger = UUID.randomUUID();

    @BeforeEach
    void prepare() {
        when(clock.instant()).thenReturn(NOW);
    }

    /** SC-001: exactly those whose line, stop or trip changes. */
    @Test
    void notifiesExactlyThePassengersWhoseSubscriptionsMatch() {
        UUID ofLine = follows(TargetKind.LINE);
        UUID ofStop = follows(TargetKind.STOP);
        UUID ofTrip = follows(TargetKind.TRIP);
        follow(UUID.randomUUID(), TargetKind.LINE, "other", copy("Other", "other", "out", "WEEKDAY"));

        assertThat(notified(change(FIRST_DAY))).containsExactlyInAnyOrder(ofLine, ofStop, ofTrip);
        assertThat(notified(change("out", "SATURDAY", FIRST_DAY))).containsExactlyInAnyOrder(ofLine, ofStop);
        assertThat(notified(change("back", "WEEKDAY", FIRST_DAY))).containsExactly(ofLine);
        assertThat(notified(new ScheduleChange(UUID.randomUUID().toString(), "gone-" + line, "out", "WEEKDAY",
                LocalDate.parse(FIRST_DAY)))).isEmpty();
    }

    @Test
    void keepsWhatIsKnown() {
        follow(passenger, TargetKind.LINE, line, copy("The line", line, null, null));
        followAt(NOW.plusSeconds(1), passenger, TargetKind.TRIP, "t1", copy("The trip", line, "out", "WEEKDAY"));
        follow(passenger, TargetKind.TRIP, "t2", copy("Another trip", line, "out", "SATURDAY"));
        ScheduleChange change = change(FIRST_DAY);

        processing.process(UUID.randomUUID(), change);

        assertThat(contents(change)).containsExactly(json.readTree("""
                {"type":"SCHEDULE","line":{"id":"%s","name":"Linha \\"1\\""},
                 "direction":{"id":"out","name":"A → B"},"serviceDayType":"WEEKDAY","effectiveFrom":"2026-12-14",
                 "because":["The line","The trip"],"endingTrips":["The trip"]}
                """.formatted(line)));
        assertThat(jdbc.sql("""
                        SELECT timetable_version_id, line_id, direction_id, service_day_type,
                            effective_from::text AS effective_from FROM schedule_change WHERE change_id = :id
                        """).param("id", change.id()).query().singleRow())
                .containsEntry("timetable_version_id", change.timetableVersionId()).containsEntry("line_id", line)
                .containsEntry("direction_id", "out").containsEntry("service_day_type", "WEEKDAY")
                .containsEntry("effective_from", FIRST_DAY);
    }

    @Test
    void withoutTripsThatEndAndWithoutNames() {
        follow(passenger, TargetKind.LINE, line, new TargetCopy("Bare", List.of(line), List.of(), List.of(),
                new TargetCopy.Copy(Map.of(), List.of(), null, null, null, null, null)));
        ScheduleChange change = change(FIRST_DAY);

        processing.process(UUID.randomUUID(), change);

        assertThat(contents(change)).containsExactly(json.readTree("""
                {"type":"SCHEDULE","line":{"id":"%s","name":"%s"},"direction":{"id":"out","name":"out"},
                 "serviceDayType":"WEEKDAY","effectiveFrom":"2026-12-14","because":["Bare"],"endingTrips":[]}
                """.formatted(line, line)));
    }

    /** What one passenger follows is not shown to another. */
    @Test
    void eachPassengerGetsTheirOwnReasons() {
        UUID ofLine = follows(TargetKind.LINE);
        UUID ofTrip = follows(TargetKind.TRIP);
        ScheduleChange change = change(FIRST_DAY);

        processing.process(UUID.randomUUID(), change);

        assertThat(content(change, ofLine).get("endingTrips")).isEmpty();
        assertThat(content(change, ofTrip).get("endingTrips")).hasSize(1);
        assertThat(content(change, ofTrip).get("because")).hasSize(1);
    }

    /** FR-015: only the type SCHEDULE counts. */
    @ParameterizedTest
    @EnumSource(ChangeType.class)
    void typeTurnedOff(ChangeType off) {
        UUID listening = follows(TargetKind.LINE);
        UUID silent = follows(TargetKind.LINE);
        preferences.set(silent, off, false);

        if (off == ChangeType.SCHEDULE) {
            assertThat(notified(change(FIRST_DAY))).containsExactly(listening);
            preferences.set(silent, off, true);
        }
        assertThat(notified(change(FIRST_DAY))).containsExactlyInAnyOrder(listening, silent);
    }

    /** A trip ends even for who does not want to be told. */
    @Test
    void tripEndsWithTheTypeTurnedOff() {
        UUID silent = follows(TargetKind.TRIP);
        preferences.set(silent, ChangeType.SCHEDULE, false);

        assertThat(notified(change(FIRST_DAY))).isEmpty();
        when(clock.instant()).thenReturn(Instant.parse("2026-12-14T00:00:00Z"));
        assertThat(subscriptions.active(silent)).isEmpty();
    }

    /** FR-013: processed on or after the first day, it is still notified, and the trip has already ended. */
    @ParameterizedTest
    @ValueSource(strings = {"2026-12-14T00:00:00Z", "2027-02-01T10:00:00Z"})
    void processedLate(String at) {
        UUID account = follows(TargetKind.TRIP);
        when(clock.instant()).thenReturn(Instant.parse(at));
        assertThat(subscriptions.active(account)).hasSize(1);

        assertThat(notified(change(FIRST_DAY))).containsExactly(account);
        assertThat(subscriptions.active(account)).isEmpty();
    }

    @Test
    void tripIsNotToldOfALaterChangeThanTheOneThatEndsIt() {
        UUID account = follows(TargetKind.TRIP);
        assertThat(notified(change(FIRST_DAY))).containsExactly(account);
        assertThat(notified(change("2026-12-21"))).isEmpty();
        assertThat(notified(change("2026-12-10"))).containsExactly(account); // and ends earlier
    }

    /** FR-026, with the disruptions: the stored change decides. */
    @Test
    void disruptionsOfTheTripAfterItsEndAreNotNotified() {
        UUID account = follows(TargetKind.TRIP);
        processing.process(UUID.randomUUID(), change(FIRST_DAY));

        assertThat(notified(ofTrip("2026-12-11"))).containsExactly(account);
        assertThat(notified(ofTrip("2026-12-14"))).isEmpty();
    }

    @Test
    void cancelledBeforeIsNotNotified() {
        UUID account = follows(TargetKind.LINE);
        subscriptions.cancel(account, TargetKind.LINE, line, NOW);

        assertThat(notified(change(FIRST_DAY))).isEmpty();
    }

    /** FR-012: announced again, it does not reach who subscribed meanwhile. */
    @Test
    void whoSubscribesLaterIsNotNotified() {
        ScheduleChange change = change(FIRST_DAY);
        assertThat(notified(change)).isEmpty();

        follows(TargetKind.LINE);

        assertThat(notified(change)).isEmpty();
    }

    /** The key is the timetable version, not the event. */
    @ParameterizedTest
    @ValueSource(ints = {2, 10})
    void repeatedInSequence(int times) {
        UUID account = follows(TargetKind.TRIP);
        ScheduleChange change = change(FIRST_DAY);
        assertThat(notified(change)).containsExactly(account);
        List<JsonNode> first = contents(change);
        when(clock.instant()).thenReturn(NOW.plusSeconds(60));

        for (int i = 1; i < times; i++) {
            assertThat(processing.process(UUID.randomUUID(), change)).isFalse();
        }

        assertThat(contents(change)).isEqualTo(first);
        assertThat(stored(change)).isEqualTo(1);
    }

    @RepeatedTest(5)
    void repeatedAtOnce() throws Exception {
        List<UUID> accounts = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            accounts.add(follows(i % 2 == 0 ? TargetKind.LINE : TargetKind.TRIP));
        }
        ScheduleChange change = change(FIRST_DAY);

        List<Boolean> results = atOnce(10, number -> processing.process(UUID.randomUUID(), change));

        assertThat(results).filteredOn(Boolean::booleanValue).hasSize(1);
        assertThat(recipients(change.id())).containsExactlyInAnyOrderElementsOf(accounts);
        assertThat(stored(change)).isEqualTo(1);
    }

    /** Whatever the order in which they end, the trip ends with the earliest. */
    @RepeatedTest(3)
    void differentChangesAtOnce() throws Exception {
        UUID ofLine = follows(TargetKind.LINE);
        UUID ofTrip = follows(TargetKind.TRIP);
        List<ScheduleChange> changes = new ArrayList<>();
        for (int day = 10; day < 18; day++) {
            changes.add(change("2026-12-" + day));
        }

        assertThat(atOnce(8, number -> processing.process(UUID.randomUUID(), changes.get(number))))
                .containsOnly(true);

        for (ScheduleChange change : changes) {
            assertThat(recipients(change.id())).contains(ofLine).doesNotHaveDuplicates();
        }
        assertThat(recipients(changes.getFirst().id())).containsExactlyInAnyOrder(ofLine, ofTrip);
        when(clock.instant()).thenReturn(Instant.parse("2026-12-09T23:59:59Z"));
        assertThat(subscriptions.active(ofTrip)).hasSize(1);
        when(clock.instant()).thenReturn(Instant.parse("2026-12-10T00:00:00Z"));
        assertThat(subscriptions.active(ofTrip)).isEmpty();
    }

    /** Interleaved: another copy holds the claim, uncommitted, while this one arrives. */
    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void copyThatWaitsTakesOverOnlyIfTheFirstIsUndone(boolean firstCommits) throws Exception {
        UUID account = follows(TargetKind.TRIP);
        ScheduleChange change = change(FIRST_DAY);
        try (ExecutorService thread = Executors.newSingleThreadExecutor();
                Connection first = dataSource.getConnection()) {
            first.setAutoCommit(false);
            try (var insert = first.prepareStatement("""
                    INSERT INTO processed_change (change_id, event_id, processed_at) VALUES (?, ?, now())
                    """)) {
                insert.setObject(1, change.id());
                insert.setObject(2, UUID.randomUUID());
                insert.executeUpdate();
            }
            Future<Boolean> second = thread.submit(() -> processing.process(UUID.randomUUID(), change));
            awaitSomeoneWaiting();
            assertThat(second.isDone()).isFalse();
            if (firstCommits) {
                first.commit();
            } else {
                first.rollback();
            }

            assertThat(second.get(10, TimeUnit.SECONDS)).isEqualTo(!firstCommits);
            first.setAutoCommit(true);
        }
        assertThat(recipients(change.id())).isEqualTo(firstCommits ? List.of() : List.of(account));
    }

    /** The same, with the real processing: the first one fails after its notifications, with a copy waiting. */
    @Test
    void copyThatWaitsTakesOverFromAProcessingThatFails() throws Exception {
        UUID account = follows(TargetKind.TRIP);
        ScheduleChange change = change(FIRST_DAY);
        CountDownLatch stored = new CountDownLatch(1);
        CountDownLatch fail = new CountDownLatch(1);
        doAnswer(call -> {
            call.callRealMethod();
            stored.countDown();
            fail.await();
            throw new IllegalStateException("stopped");
        }).doCallRealMethod().when(inbox).add(any(), any(), any(), any());
        try (ExecutorService threads = Executors.newFixedThreadPool(2)) {
            Future<Boolean> first = threads.submit(() -> processing.process(UUID.randomUUID(), change));
            assertThat(stored.await(10, TimeUnit.SECONDS)).isTrue();
            Future<Boolean> second = threads.submit(() -> processing.process(UUID.randomUUID(), change));
            try {
                awaitSomeoneWaiting();
            } finally {
                fail.countDown();
            }

            assertThatThrownBy(first::get).hasRootCauseMessage("stopped");
            assertThat(second.get(10, TimeUnit.SECONDS)).isTrue();
        }
        assertThat(recipients(change.id())).containsExactly(account);
        assertThat(stored(change)).isEqualTo(1);
    }

    /** Confirmed after the claim and before the subscriptions are read. */
    @Test
    void cancelledTurnedOffOrSubscribedBeforeTheSubscriptionsAreRead() {
        UUID cancels = follows(TargetKind.TRIP);
        UUID turnsOff = follows(TargetKind.TRIP);
        UUID stays = follows(TargetKind.TRIP);
        List<UUID> late = new ArrayList<>();
        ScheduleChange change = change(FIRST_DAY);
        doAnswer(call -> {
            late.add(changeOfMind(cancels, turnsOff));
            return call.callRealMethod();
        }).when(inbox).followersOf(any());

        assertThat(notified(change)).containsExactlyInAnyOrder(stays, late.getFirst());
    }

    /** Confirmed after they are read: who subscribed is not told, but what was subscribed ends. */
    @Test
    void cancelledTurnedOffOrSubscribedAfterTheSubscriptionsAreRead() {
        UUID cancels = follows(TargetKind.TRIP);
        UUID turnsOff = follows(TargetKind.TRIP);
        List<UUID> late = new ArrayList<>();
        ScheduleChange change = change(FIRST_DAY);
        doAnswer(call -> {
            Object followers = call.callRealMethod();
            late.add(changeOfMind(cancels, turnsOff));
            return followers;
        }).when(inbox).followersOf(any());

        assertThat(notified(change)).containsExactlyInAnyOrder(cancels, turnsOff);
        assertThat(contents(change)).allSatisfy(content -> assertThat(content.get("endingTrips")).hasSize(1));
        assertThat(subscriptions.active(late.getFirst())).hasSize(1);
        when(clock.instant()).thenReturn(Instant.parse("2026-12-14T00:00:00Z"));
        assertThat(subscriptions.active(late.getFirst())).isEmpty();
    }

    /** A cancellation and a choice still open in another transaction: processing does not wait for them. */
    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void cancellationStillOpenDoesNotStopTheProcessing(boolean commits) throws Exception {
        UUID cancels = follows(TargetKind.LINE);
        UUID turnsOff = follows(TargetKind.LINE);
        CountDownLatch open = new CountDownLatch(1);
        CountDownLatch end = new CountDownLatch(1);
        try (ExecutorService thread = Executors.newSingleThreadExecutor()) {
            Future<?> other = thread.submit(() -> transaction.executeWithoutResult(status -> {
                subscriptions.cancel(cancels, TargetKind.LINE, line, NOW);
                preferences.set(turnsOff, ChangeType.SCHEDULE, false);
                open.countDown();
                hold(end);
                if (!commits) {
                    status.setRollbackOnly();
                }
            }));
            assertThat(open.await(10, TimeUnit.SECONDS)).isTrue();

            List<UUID> meanwhile;
            try {
                meanwhile = notified(change(FIRST_DAY));
            } finally {
                end.countDown();
            }
            assertThat(meanwhile).containsExactlyInAnyOrder(cancels, turnsOff);
            other.get(10, TimeUnit.SECONDS);
        }
        assertThat(notified(change(FIRST_DAY))).hasSize(commits ? 0 : 2);
    }

    /** A processing not confirmed yet ends nothing, and does not make who subscribes wait. */
    @Test
    void openProcessingDoesNotBlockSubscriptions() throws Exception {
        UUID account = follows(TargetKind.TRIP);
        ScheduleChange change = change(FIRST_DAY);
        CountDownLatch open = new CountDownLatch(1);
        CountDownLatch end = new CountDownLatch(1);
        doAnswer(call -> {
            call.callRealMethod();
            open.countDown();
            hold(end);
            return null;
        }).when(inbox).add(any(), any(), any(), any());
        when(clock.instant()).thenReturn(Instant.parse("2026-12-14T10:00:00Z"));
        try (ExecutorService thread = Executors.newSingleThreadExecutor()) {
            Future<Boolean> first = thread.submit(() -> processing.process(UUID.randomUUID(), change));
            assertThat(open.await(10, TimeUnit.SECONDS)).isTrue();
            try {
                assertThat(subscriptions.active(account)).hasSize(1);
                follows(TargetKind.TRIP);
                subscriptions.cancel(follows(TargetKind.TRIP), TargetKind.TRIP, "t1", NOW);
            } finally {
                end.countDown();
            }
            assertThat(first.get(10, TimeUnit.SECONDS)).isTrue();
        }
        assertThat(subscriptions.active(account)).isEmpty();
    }

    @Test
    void failureAfterHalfOfTheNotificationsUndoesAllAndTheNextAttemptGivesAllOnce() {
        List<UUID> accounts = List.of(follows(TargetKind.LINE), follows(TargetKind.TRIP), follows(TargetKind.STOP),
                follows(TargetKind.TRIP));
        ScheduleChange change = change(FIRST_DAY);
        doCallRealMethod().doCallRealMethod().doThrow(new IllegalStateException("half")).doCallRealMethod()
                .when(inbox).add(any(), any(), any(), any());

        assertThatThrownBy(() -> processing.process(UUID.randomUUID(), change)).hasMessage("half");
        assertThat(recipients(change.id())).isEmpty();
        assertThat(stored(change)).isZero();

        assertThat(notified(change)).containsExactlyInAnyOrderElementsOf(accounts);
    }

    /** SC-003 leaves 10 seconds; 2000 passengers of a trip fit in them. */
    @Test
    void manyPassengers() {
        for (int i = 0; i < 2000; i++) {
            follows(TargetKind.TRIP);
        }
        ScheduleChange change = change(FIRST_DAY);
        long start = System.nanoTime();

        processing.process(UUID.randomUUID(), change);

        assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(8));
        assertThat(recipients(change.id())).hasSize(2000).doesNotHaveDuplicates();
    }

    private UUID follows(TargetKind kind) {
        UUID account = UUID.randomUUID();
        String id = kind == TargetKind.LINE ? line : kind == TargetKind.STOP ? "a" : "t1";
        boolean trip = kind == TargetKind.TRIP;
        follow(account, kind, id, copy("The " + kind, line, trip ? "out" : null, trip ? "WEEKDAY" : null));
        return account;
    }

    /** Made at NOW, whatever the clock of the test says. */
    private void follow(UUID account, TargetKind kind, String id, TargetCopy copy) {
        followAt(NOW, account, kind, id, copy);
    }

    private void followAt(Instant at, UUID account, TargetKind kind, String id, TargetCopy copy) {
        assertThat(subscriptions.add(account, new Subscription(kind, id, copy.label(), at), copy)).isTrue();
    }

    private TargetCopy copy(String label, String ofLine, String direction, String dayType) {
        return new TargetCopy(label, List.of(ofLine), List.of("a-" + line), List.of(), new TargetCopy.Copy(
                Map.of(ofLine, "Linha \"1\""),
                List.of(new TargetCopy.DirectionName(ofLine, "back", "B → A"),
                        new TargetCopy.DirectionName("another", "out", "Wrong"),
                        new TargetCopy.DirectionName(ofLine, "out", "A → B")),
                List.of(new TargetCopy.Direction(ofLine, "out")), ofLine, direction, dayType,
                List.of(new TargetCopy.Call("a-" + line, "10:00", 0))));
    }

    private ScheduleChange change(String firstDay) {
        return change("out", "WEEKDAY", firstDay);
    }

    private ScheduleChange change(String direction, String dayType, String firstDay) {
        return new ScheduleChange(UUID.randomUUID().toString(), line, direction, dayType, LocalDate.parse(firstDay));
    }

    private Disruption ofTrip(String day) {
        return new Disruption(UUID.randomUUID(), ChangeType.CANCELLATION, Scope.TRIP, line, "out", "t1",
                LocalDate.parse(day), List.of(), Instant.parse(day + "T10:00:00Z"), Instant.parse(day + "T10:30:00Z"),
                null, null);
    }

    /** In another transaction; the account that subscribed. */
    private UUID changeOfMind(UUID cancels, UUID turnsOff) throws Exception {
        try (ExecutorService thread = Executors.newSingleThreadExecutor()) {
            return thread.submit(() -> {
                subscriptions.cancel(cancels, TargetKind.TRIP, "t1", NOW);
                preferences.set(turnsOff, ChangeType.SCHEDULE, false);
                return follows(TargetKind.TRIP);
            }).get(10, TimeUnit.SECONDS);
        }
    }

    /** Processes it and tells who has a notification of it. */
    private List<UUID> notified(ScheduleChange change) {
        processing.process(UUID.randomUUID(), change);
        return recipients(change.id());
    }

    private List<UUID> notified(Disruption disruption) {
        disruptions.process(UUID.randomUUID(), disruption);
        return recipients(disruption.id());
    }

    private List<UUID> recipients(UUID changeId) {
        return jdbc.sql("SELECT account_id FROM notification WHERE change_id = :id").param("id", changeId)
                .query(UUID.class).list();
    }

    private List<JsonNode> contents(ScheduleChange change) {
        return jdbc.sql("SELECT content::text FROM notification WHERE change_id = :id").param("id", change.id())
                .query(String.class).list().stream().map(text -> (JsonNode) json.readTree(text)).toList();
    }

    private JsonNode content(ScheduleChange change, UUID account) {
        return json.readTree(jdbc.sql("""
                        SELECT content::text FROM notification WHERE change_id = :id AND account_id = :account
                        """).param("id", change.id()).param("account", account).query(String.class).single());
    }

    private int stored(ScheduleChange change) {
        return jdbc.sql("SELECT count(*) FROM schedule_change WHERE change_id = :id").param("id", change.id())
                .query(Integer.class).single();
    }

    /** Waits until a session of this database is stopped by the claim of another. */
    private void awaitSomeoneWaiting() {
        await().atMost(Duration.ofSeconds(10)).until(() -> jdbc.sql("""
                        SELECT count(*) FROM pg_stat_activity
                        WHERE datname = current_database() AND wait_event_type = 'Lock'
                            AND query LIKE '%INSERT INTO processed_change%'
                        """).query(Integer.class).single() > 0);
    }

    private static void hold(CountDownLatch latch) {
        try {
            latch.await();
        } catch (InterruptedException e) {
            throw new IllegalStateException(e);
        }
    }

    /** One numbered piece of work. */
    private interface Work<T> {
        T run(int number) throws Exception;
    }

    private static <T> List<T> atOnce(int times, Work<T> work) throws Exception {
        CyclicBarrier start = new CyclicBarrier(times);
        AtomicInteger next = new AtomicInteger();
        List<Callable<T>> calls = new ArrayList<>();
        for (int i = 0; i < times; i++) {
            calls.add(() -> {
                int number = next.getAndIncrement();
                start.await();
                return work.run(number);
            });
        }
        List<T> results = new ArrayList<>();
        try (ExecutorService threads = Executors.newFixedThreadPool(times)) {
            for (Future<T> result : threads.invokeAll(calls)) {
                results.add(result.get());
            }
        }
        return results;
    }
}
