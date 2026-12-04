package metro.notification.inbox;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doCallRealMethod;
import static org.mockito.Mockito.when;

import java.sql.Connection;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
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
 * 009 T023: one disruption, one notification for each affected passenger, against PostgreSQL (FR-008 to FR-013, FR-016,
 * FR-027; SC-001, SC-002; research P-05, P-07). Each test has its own line, so tests do not see each other.
 */
@SpringBootTest
class ProcessingTest {

    private static final Instant NOW = Instant.parse("2026-12-03T09:41:00.123456Z");
    private static final Instant START = Instant.parse("2026-12-03T10:00:00Z");
    private static final Instant END = Instant.parse("2026-12-03T12:00:00Z");
    private static final String NOTICE = "<b>Obras</b> \"Ação\" 🚍";

    @DynamicPropertySource
    static void containers(DynamicPropertyRegistry registry) {
        ContainersSupport.register(registry);
    }

    @Autowired
    private Processing processing;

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
    private final String stopA = "a-" + UUID.randomUUID();
    private final String stopB = "b-" + UUID.randomUUID();
    private final String trip = "t-" + UUID.randomUUID();
    private final UUID passenger = UUID.randomUUID();

    @BeforeEach
    void prepare() {
        when(clock.instant()).thenReturn(NOW);
    }

    /** Each type and scope, with passengers that follow what is affected and what is not (SC-001). */
    @Test
    void notifiesExactlyThePassengersWhoseSubscriptionsMatch() {
        UUID ofLine = follows(TargetKind.LINE, line);
        UUID ofStopA = follows(TargetKind.STOP, stopA);
        UUID ofStopB = follows(TargetKind.STOP, stopB);
        UUID ofTrip = follows(TargetKind.TRIP, trip);
        follow(UUID.randomUUID(), TargetKind.LINE, "other", copy("Other", List.of("other"), List.of("x"), List.of()));
        follow(UUID.randomUUID(), TargetKind.STOP, "x", copy("X", List.of("other"), List.of("x"), List.of()));

        assertThat(notified(ofLine(ChangeType.DELAY))).containsExactlyInAnyOrder(ofLine, ofStopA, ofStopB, ofTrip);
        assertThat(notified(ofLine(ChangeType.CANCELLATION)))
                .containsExactlyInAnyOrder(ofLine, ofStopA, ofStopB, ofTrip);
        assertThat(notified(ofTrip(ChangeType.DELAY))).containsExactlyInAnyOrder(ofLine, ofStopA, ofTrip);
        assertThat(notified(ofTrip(ChangeType.CANCELLATION))).containsExactlyInAnyOrder(ofLine, ofStopA, ofTrip);
        assertThat(notified(ofLine(ChangeType.DIVERSION, stopA))).containsExactlyInAnyOrder(ofLine, ofStopA, ofTrip);
        assertThat(notified(ofTrip(ChangeType.DIVERSION, stopB))).containsExactlyInAnyOrder(ofLine, ofStopB, ofTrip);
        assertThat(notified(ofStop(stopB))).containsExactlyInAnyOrder(ofLine, ofStopB);
        assertThat(notified(ofStop(stopA))).containsExactlyInAnyOrder(ofLine, ofStopA, ofTrip);
    }

    /** A stop diverted for a trip of a line that its copy does not have (FR-010 looks at the stop only). */
    @Test
    void stopOfAnotherLineIsToldOfATripDiversion() {
        follow(passenger, TargetKind.STOP, stopA, copy(stopA, List.of("another"), List.of(stopA), List.of()));

        assertThat(notified(ofTrip(ChangeType.DIVERSION, stopA))).containsExactly(passenger);
    }

    @Test
    void keepsWhatIsKnownOfALineDisruption() {
        follows(TargetKind.LINE, line);
        Disruption disruption = ofLine(ChangeType.DELAY);

        processing.process(UUID.randomUUID(), disruption);

        assertThat(contents(disruption)).containsExactly(json.readTree("""
                {"type":"DELAY","scope":"LINE","line":{"id":"%s","name":"Linha \\"1\\""},"stops":[],
                 "periodStart":"2026-12-03T10:00:00Z","periodEnd":"2026-12-03T12:00:00Z","delayMinutes":10,
                 "notice":"<b>Obras</b> \\"Ação\\" 🚍","because":["Label of %s"]}
                """.formatted(line, line)));
        Map<String, Object> row = jdbc.sql("""
                        SELECT received_at, read_at, p.event_id IS NOT NULL AS event, p.processed_at
                        FROM notification n JOIN processed_change p USING (change_id) WHERE change_id = :id
                        """).param("id", disruption.id()).query().singleRow();
        assertThat(row).containsEntry("read_at", null).containsEntry("event", true)
                .containsEntry("received_at", Timestamp.from(NOW)).containsEntry("processed_at", Timestamp.from(NOW));
    }

    @Test
    void keepsTheDirectionServiceDayAndDepartureOfATrip() {
        follows(TargetKind.LINE, line);
        Disruption disruption = ofTrip(ChangeType.DIVERSION, stopB, stopA);

        processing.process(UUID.randomUUID(), disruption);

        assertThat(contents(disruption)).containsExactly(json.readTree("""
                {"type":"DIVERSION","scope":"TRIP","line":{"id":"%s","name":"Linha \\"1\\""},"tripId":"%s",
                 "direction":{"id":"out","name":"A → B"},"serviceDate":"2026-12-03",
                 "departureAt":"2026-12-03T10:00:00Z","stops":[{"id":"%s","name":"Stop B"},{"id":"%s","name":"Stop A"}],
                 "periodStart":"2026-12-03T10:00:00Z","periodEnd":"2026-12-03T12:00:00Z",
                 "notice":"<b>Obras</b> \\"Ação\\" 🚍","because":["Label of %s"]}
                """.formatted(line, trip, stopB, stopA, line)));
    }

    @Test
    void keepsTheNameOfAStop() {
        follows(TargetKind.STOP, stopA);
        Disruption disruption = ofStop(stopA);

        processing.process(UUID.randomUUID(), disruption);

        assertThat(contents(disruption)).containsExactly(json.readTree("""
                {"type":"STOP","scope":"STOP","stops":[{"id":"%s","name":"Stop A"}],
                 "periodStart":"2026-12-03T10:00:00Z","periodEnd":"2026-12-03T12:00:00Z","because":["Label of %s"]}
                """.formatted(stopA, stopA)));
    }

    @Test
    void nameThatNoCopyKnowsStaysAsIdentifier() {
        follow(passenger, TargetKind.LINE, line, bareLine());
        Disruption disruption = ofTrip(ChangeType.DIVERSION, stopB);

        processing.process(UUID.randomUUID(), disruption);

        JsonNode content = contents(disruption).getFirst();
        assertThat(content.at("/line/name").asString()).isEqualTo(line);
        assertThat(content.at("/direction/name").asString()).isEqualTo("out");
        assertThat(content.at("/stops/0/name").asString()).isEqualTo(stopB);
    }

    /** One notification, with the names that any of the matched subscriptions knows. */
    @Test
    void severalMatchingSubscriptionsGiveOneNotification() {
        follow(passenger, TargetKind.LINE, line, bareLine());
        follow(passenger, TargetKind.STOP, stopA, copyOf(TargetKind.STOP, stopA));
        follow(passenger, TargetKind.TRIP, trip, copyOf(TargetKind.TRIP, trip));
        follow(passenger, TargetKind.STOP, stopB, copyOf(TargetKind.STOP, stopB)); // not affected
        Disruption disruption = ofTrip(ChangeType.DELAY);

        processing.process(UUID.randomUUID(), disruption);

        assertThat(contents(disruption)).hasSize(1);
        JsonNode content = contents(disruption).getFirst();
        assertThat(content.at("/line/name").asString()).isEqualTo("Linha \"1\"");
        assertThat(content.at("/direction/name").asString()).isEqualTo("A → B");
        assertThat(because(disruption, passenger))
                .containsExactlyInAnyOrder("Bare line", "Label of " + stopA, "Label of " + trip);
    }

    /** What one passenger follows is not shown to another. */
    @Test
    void eachPassengerGetsTheirOwnReasons() {
        UUID ofLine = follows(TargetKind.LINE, line);
        UUID ofStop = follows(TargetKind.STOP, stopA);
        Disruption disruption = ofLine(ChangeType.DELAY);

        processing.process(UUID.randomUUID(), disruption);

        assertThat(because(disruption, ofLine)).containsExactly("Label of " + line);
        assertThat(because(disruption, ofStop)).containsExactly("Label of " + stopA);
    }

    @ParameterizedTest
    @EnumSource(ChangeType.class)
    void typeTurnedOffIsNotNotified(ChangeType off) {
        UUID listening = follows(TargetKind.LINE, line);
        UUID silent = follows(TargetKind.LINE, line);
        preferences.set(silent, off, false);

        for (ChangeType type : ChangeType.values()) {
            if (type == off) {
                assertThat(notified(anyOf(type))).containsExactly(listening);
            } else {
                assertThat(notified(anyOf(type))).containsExactlyInAnyOrder(listening, silent);
            }
        }
        preferences.set(silent, off, true);
        assertThat(notified(anyOf(off))).containsExactlyInAnyOrder(listening, silent);
    }

    @Test
    void cancelledBeforeIsNotNotified() {
        UUID account = follows(TargetKind.LINE, line);
        subscriptions.cancel(account, TargetKind.LINE, line, NOW);

        assertThat(notified(ofLine(ChangeType.DELAY))).isEmpty();
    }

    @Test
    void whoSubscribesLaterIsNotNotifiedEvenWhenItIsAnnouncedAgain() {
        UUID early = follows(TargetKind.LINE, line);
        Disruption disruption = ofLine(ChangeType.DELAY);
        assertThat(notified(disruption)).containsExactly(early);

        follows(TargetKind.LINE, line);

        assertThat(notified(disruption)).containsExactly(early);
    }

    /** FR-012: with nobody to notify it is processed too, so announcing it again reaches nobody. */
    @Test
    void nobodyToNotify() {
        Disruption disruption = ofLine(ChangeType.DELAY);
        assertThat(notified(disruption)).isEmpty();
        assertThat(processed(disruption)).isEqualTo(1);

        follows(TargetKind.LINE, line);

        assertThat(notified(disruption)).isEmpty();
    }

    /** FR-013: processed late, it is still notified. */
    @Test
    void periodAlreadyEnded() {
        UUID account = follows(TargetKind.LINE, line);
        when(clock.instant()).thenReturn(END.plus(Duration.ofDays(30)));

        assertThat(notified(ofLine(ChangeType.DELAY))).containsExactly(account);
    }

    /** The key is the disruption, not the event, and what was given does not change. */
    @ParameterizedTest
    @ValueSource(ints = {2, 10})
    void repeatedInSequence(int times) {
        UUID account = follows(TargetKind.LINE, line);
        Disruption disruption = ofLine(ChangeType.DELAY);
        assertThat(notified(disruption)).containsExactly(account);
        List<Map<String, Object>> first = rows(disruption);
        jdbc.sql("UPDATE notification SET read_at = received_at WHERE change_id = :id").param("id", disruption.id())
                .update();
        when(clock.instant()).thenReturn(NOW.plusSeconds(60));

        for (int i = 1; i < times; i++) {
            assertThat(processing.process(UUID.randomUUID(), disruption)).isFalse();
        }

        assertThat(rows(disruption)).isEqualTo(first);
        assertThat(jdbc.sql("SELECT count(*) FROM notification WHERE change_id = :id AND read_at = :at")
                .param("id", disruption.id()).param("at", OffsetDateTime.ofInstant(NOW, ZoneOffset.UTC))
                .query(Integer.class).single()).isEqualTo(1);
    }

    @RepeatedTest(5)
    void repeatedAtOnce() throws Exception {
        List<UUID> accounts = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            accounts.add(follows(TargetKind.LINE, line));
        }
        Disruption disruption = ofLine(ChangeType.DELAY);

        List<Boolean> results = atOnce(10, number -> processing.process(UUID.randomUUID(), disruption));

        assertThat(results).filteredOn(Boolean::booleanValue).hasSize(1);
        assertThat(recipients(disruption)).containsExactlyInAnyOrderElementsOf(accounts);
    }

    @RepeatedTest(3)
    void differentDisruptionsAtOnceDoNotDisturbEachOther() throws Exception {
        UUID account = follows(TargetKind.LINE, line);
        List<Disruption> disruptions = disruptions(8);

        List<Boolean> results =
                atOnce(8, number -> processing.process(UUID.randomUUID(), disruptions.get(number)));

        assertThat(results).containsOnly(true);
        for (Disruption disruption : disruptions) {
            assertThat(recipients(disruption)).containsExactly(account);
        }
    }

    /** Interleaved: another copy holds the claim, uncommitted, while this one arrives. */
    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void copyThatWaitsTakesOverOnlyIfTheFirstIsUndone(boolean firstCommits) throws Exception {
        UUID account = follows(TargetKind.LINE, line);
        Disruption disruption = ofLine(ChangeType.DELAY);
        try (ExecutorService thread = Executors.newSingleThreadExecutor();
                Connection first = dataSource.getConnection()) {
            first.setAutoCommit(false);
            try (var insert = first.prepareStatement("""
                    INSERT INTO processed_change (change_id, event_id, processed_at) VALUES (?, ?, now())
                    """)) {
                insert.setObject(1, disruption.id());
                insert.setObject(2, UUID.randomUUID());
                insert.executeUpdate();
            }
            Future<Boolean> second = thread.submit(() -> processing.process(UUID.randomUUID(), disruption));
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
        assertThat(recipients(disruption)).isEqualTo(firstCommits ? List.of() : List.of(account));
    }

    /** The same, with the real processing: the first one fails after its notifications, with a copy waiting. */
    @Test
    void copyThatWaitsTakesOverFromAProcessingThatFails() throws Exception {
        UUID account = follows(TargetKind.LINE, line);
        Disruption disruption = ofLine(ChangeType.DELAY);
        CountDownLatch stored = new CountDownLatch(1);
        CountDownLatch fail = new CountDownLatch(1);
        doAnswer(call -> {
            call.callRealMethod();
            stored.countDown();
            fail.await();
            throw new IllegalStateException("stopped");
        }).doCallRealMethod().when(inbox).add(any(), any(), any(), any());
        try (ExecutorService threads = Executors.newFixedThreadPool(2)) {
            Future<Boolean> first = threads.submit(() -> processing.process(UUID.randomUUID(), disruption));
            assertThat(stored.await(10, TimeUnit.SECONDS)).isTrue();
            Future<Boolean> second = threads.submit(() -> processing.process(UUID.randomUUID(), disruption));
            try {
                awaitSomeoneWaiting();
            } finally {
                fail.countDown();
            }

            assertThatThrownBy(first::get).hasRootCauseMessage("stopped");
            assertThat(second.get(10, TimeUnit.SECONDS)).isTrue();
        }
        assertThat(recipients(disruption)).containsExactly(account);
    }

    /** Confirmed after the claim and before the subscriptions are read: none. */
    @Test
    void cancelledOrTurnedOffBeforeTheSubscriptionsAreRead() {
        UUID cancels = follows(TargetKind.LINE, line);
        UUID turnsOff = follows(TargetKind.LINE, line);
        UUID stays = follows(TargetKind.LINE, line);
        Disruption disruption = ofLine(ChangeType.DELAY);
        doAnswer(call -> {
            cancelAndTurnOff(cancels, turnsOff);
            return call.callRealMethod();
        }).when(inbox).followers(any());

        assertThat(notified(disruption)).containsExactly(stays);
    }

    /** Confirmed after they are read: one complete notification, and no error. */
    @Test
    void cancelledOrTurnedOffAfterTheSubscriptionsAreRead() {
        UUID cancels = follows(TargetKind.LINE, line);
        UUID turnsOff = follows(TargetKind.LINE, line);
        Disruption disruption = ofLine(ChangeType.DELAY);
        doAnswer(call -> {
            Object followers = call.callRealMethod();
            cancelAndTurnOff(cancels, turnsOff);
            return followers;
        }).when(inbox).followers(any());

        assertThat(notified(disruption)).containsExactlyInAnyOrder(cancels, turnsOff);
        assertThat(contents(disruption)).allSatisfy(content -> assertThat(content.get("because")).hasSize(1));
    }

    /** A cancellation and a choice still open in another transaction: processing does not wait for them. */
    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void cancellationStillOpenDoesNotStopTheProcessing(boolean commits) throws Exception {
        UUID cancels = follows(TargetKind.LINE, line);
        UUID turnsOff = follows(TargetKind.LINE, line);
        CountDownLatch open = new CountDownLatch(1);
        CountDownLatch end = new CountDownLatch(1);
        try (ExecutorService thread = Executors.newSingleThreadExecutor()) {
            Future<?> other = thread.submit(() -> transaction.executeWithoutResult(status -> {
                subscriptions.cancel(cancels, TargetKind.LINE, line, NOW);
                preferences.set(turnsOff, ChangeType.DELAY, false);
                open.countDown();
                hold(end);
                if (!commits) {
                    status.setRollbackOnly();
                }
            }));
            assertThat(open.await(10, TimeUnit.SECONDS)).isTrue();

            List<UUID> meanwhile;
            try {
                meanwhile = notified(ofLine(ChangeType.DELAY));
            } finally {
                end.countDown();
            }
            assertThat(meanwhile).containsExactlyInAnyOrder(cancels, turnsOff);
            other.get(10, TimeUnit.SECONDS);
        }
        assertThat(notified(ofLine(ChangeType.DELAY))).hasSize(commits ? 0 : 2);
    }

    /** A passenger replaces one subscription by another, in one step: always seen with exactly one of them. */
    @RepeatedTest(5)
    void changingSubscriptionsMeanwhileGivesOneCompleteNotification() throws Exception {
        follow(passenger, TargetKind.LINE, line, copyOf(TargetKind.LINE, line));
        List<Disruption> disruptions = disruptions(20);

        atOnce(2, number -> {
            for (int i = 0; i < disruptions.size(); i++) {
                if (number == 0) {
                    processing.process(UUID.randomUUID(), disruptions.get(i));
                } else {
                    replace(TargetKind.LINE, line, TargetKind.STOP, stopA);
                    replace(TargetKind.STOP, stopA, TargetKind.LINE, line);
                }
            }
            return number;
        });

        for (Disruption disruption : disruptions) {
            assertThat(recipients(disruption)).containsExactly(passenger);
            assertThat(contents(disruption).getFirst().get("because")).hasSize(1);
        }
    }

    @Test
    void failureAfterHalfOfTheNotificationsUndoesAllAndTheNextAttemptGivesAllOnce() {
        List<UUID> accounts = List.of(follows(TargetKind.LINE, line), follows(TargetKind.LINE, line),
                follows(TargetKind.LINE, line), follows(TargetKind.LINE, line));
        Disruption disruption = ofLine(ChangeType.DELAY);
        doCallRealMethod().doCallRealMethod().doThrow(new IllegalStateException("half")).doCallRealMethod()
                .when(inbox).add(any(), any(), any(), any());

        assertThatThrownBy(() -> processing.process(UUID.randomUUID(), disruption)).hasMessage("half");
        assertThat(recipients(disruption)).isEmpty();
        assertThat(processed(disruption)).isZero();

        assertThat(notified(disruption)).containsExactlyInAnyOrderElementsOf(accounts);
    }

    /** The second protection: the database refuses a second notification of a change for an account. */
    @Test
    void databaseRefusesASecondNotification() {
        follow(passenger, TargetKind.LINE, line, copyOf(TargetKind.LINE, line));
        Disruption disruption = ofLine(ChangeType.DELAY);
        processing.process(UUID.randomUUID(), disruption);

        assertThatThrownBy(() -> jdbc.sql("""
                        INSERT INTO notification (account_id, change_id, content, received_at)
                        VALUES (:account, :change, '{}', now())
                        """).param("account", passenger).param("change", disruption.id()).update())
                .hasMessageContaining("uq_notification_change");
    }

    /** SC-003 leaves 10 seconds; 2000 passengers fit in them. */
    @Test
    void manyPassengers() {
        for (int i = 0; i < 2000; i++) {
            follows(TargetKind.LINE, line);
        }
        Disruption disruption = ofLine(ChangeType.DELAY);
        long start = System.nanoTime();

        processing.process(UUID.randomUUID(), disruption);

        assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(8));
        assertThat(recipients(disruption)).hasSize(2000).doesNotHaveDuplicates();
    }

    private UUID follows(TargetKind kind, String id) {
        UUID account = UUID.randomUUID();
        follow(account, kind, id, copyOf(kind, id));
        return account;
    }

    private void follow(UUID account, TargetKind kind, String id, TargetCopy copy) {
        subscriptions.add(account, new Subscription(kind, id, copy.label(), NOW), copy);
    }

    private void replace(TargetKind kind, String id, TargetKind otherKind, String otherId) {
        transaction.executeWithoutResult(status -> {
            subscriptions.cancel(passenger, kind, id, NOW);
            follow(passenger, otherKind, otherId, copyOf(otherKind, otherId));
        });
    }

    private void cancelAndTurnOff(UUID cancels, UUID turnsOff) throws Exception {
        try (ExecutorService thread = Executors.newSingleThreadExecutor()) {
            thread.submit(() -> {
                subscriptions.cancel(cancels, TargetKind.LINE, line, NOW);
                preferences.set(turnsOff, ChangeType.DELAY, false);
            }).get(10, TimeUnit.SECONDS);
        }
    }

    /** The trip calls at stop A only, at 10:00 of weekdays; the line has both stops. */
    private TargetCopy copyOf(TargetKind kind, String id) {
        return switch (kind) {
            case LINE -> copy(id, List.of(line), List.of(stopA, stopB), List.of());
            case STOP -> copy(id, List.of(line), List.of(id), id.equals(stopA) ? List.of(trip) : List.of());
            case TRIP -> copy(id, List.of(line), List.of(stopA), List.of());
        };
    }

    private TargetCopy copy(String id, List<String> lines, List<String> stops, List<String> trips) {
        return new TargetCopy("Label of " + id, lines, stops, trips, new TargetCopy.Copy(
                Map.of(line, "Linha \"1\"", stopA, "Stop A", stopB, "Stop B"),
                List.of(new TargetCopy.DirectionName(line, "back", "B → A"),
                        new TargetCopy.DirectionName("another", "out", "Wrong"),
                        new TargetCopy.DirectionName(line, "out", "A → B")),
                null, lines.getFirst(), "out", "WEEKDAY", List.of(new TargetCopy.Call(stopA, "10:00", 0))));
    }

    /** A subscription whose copy knows no names. */
    private TargetCopy bareLine() {
        return new TargetCopy("Bare line", List.of(line), List.of(stopA), List.of(),
                new TargetCopy.Copy(Map.of(), List.of(), null, null, null, null, null));
    }

    /** A disruption of the type that matches the line. */
    private Disruption anyOf(ChangeType type) {
        return switch (type) {
            case STOP -> ofStop(stopA);
            case DIVERSION -> ofLine(type, stopA);
            default -> ofLine(type);
        };
    }

    private List<Disruption> disruptions(int count) {
        List<Disruption> disruptions = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            disruptions.add(ofLine(ChangeType.DELAY));
        }
        return disruptions;
    }

    private Disruption ofLine(ChangeType type, String... stops) {
        return new Disruption(UUID.randomUUID(), type, Scope.LINE, line, null, null, null, List.of(stops), START, END,
                type == ChangeType.DELAY ? 10 : null, NOTICE);
    }

    private Disruption ofTrip(ChangeType type, String... stops) {
        return new Disruption(UUID.randomUUID(), type, Scope.TRIP, line, "out", trip, LocalDate.parse("2026-12-03"),
                List.of(stops), START, END, type == ChangeType.DELAY ? 10 : null, NOTICE);
    }

    private Disruption ofStop(String stop) {
        return new Disruption(UUID.randomUUID(), ChangeType.STOP, Scope.STOP, null, null, null, null, List.of(stop),
                START, END, null, null);
    }

    /** Processes it and tells who has a notification of it. */
    private List<UUID> notified(Disruption disruption) {
        processing.process(UUID.randomUUID(), disruption);
        return recipients(disruption);
    }

    private List<UUID> recipients(Disruption disruption) {
        return jdbc.sql("SELECT account_id FROM notification WHERE change_id = :id").param("id", disruption.id())
                .query(UUID.class).list();
    }

    private List<Map<String, Object>> rows(Disruption disruption) {
        return jdbc.sql("SELECT id, content::text, received_at FROM notification WHERE change_id = :id")
                .param("id", disruption.id()).query().listOfRows();
    }

    private List<JsonNode> contents(Disruption disruption) {
        return jdbc.sql("SELECT content::text FROM notification WHERE change_id = :id").param("id", disruption.id())
                .query(String.class).list().stream().map(text -> (JsonNode) json.readTree(text)).toList();
    }

    private List<String> because(Disruption disruption, UUID account) {
        String content = jdbc.sql("""
                        SELECT content::text FROM notification WHERE change_id = :id AND account_id = :account
                        """).param("id", disruption.id()).param("account", account).query(String.class).single();
        List<String> labels = new ArrayList<>();
        json.readTree(content).get("because").forEach(label -> labels.add(label.asString()));
        return labels;
    }

    private int processed(Disruption disruption) {
        return jdbc.sql("SELECT count(*) FROM processed_change WHERE change_id = :id").param("id", disruption.id())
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
