package metro.notification.subscriptions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.zaxxer.hikari.HikariDataSource;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;
import javax.sql.DataSource;
import metro.notification.ContainersSupport;
import metro.notification.network.Network;
import metro.notification.network.NetworkUnavailableException;
import metro.notification.network.TargetCopy;
import metro.notification.network.TargetKind;
import metro.notification.security.ApiException;
import metro.notification.security.ErrorCode;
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

/** 009 T010: subscriptions against PostgreSQL (FR-001 to FR-006, FR-023; SC-002; research P-03, P-04). */
@SpringBootTest
class SubscriptionsTest {

    private static final Instant NOW = Instant.parse("2026-12-03T10:00:00.123456Z");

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

    @MockitoSpyBean
    private SubscriptionRepository repository;

    @MockitoBean
    private Network network;

    @MockitoBean
    private Clock clock;

    private final UUID account = UUID.randomUUID();
    private final UUID other = UUID.randomUUID();

    @BeforeEach
    void prepare() {
        when(clock.instant()).thenReturn(NOW);
        when(network.find(any(), anyString())).thenAnswer(call -> Optional.of(copy(call.getArgument(1))));
    }

    @ParameterizedTest
    @EnumSource(TargetKind.class)
    void subscribes(TargetKind kind) {
        SubscriptionService.Result result = subscriptions.subscribe(account, kind, "t1");

        assertThat(result.created()).isTrue();
        assertThat(result.subscription()).isEqualTo(new Subscription(kind, "t1", "Name of t1", NOW));
        assertThat(subscriptions.active(account)).containsExactly(result.subscription());
        Map<String, Object> row = jdbc.sql("""
                        SELECT array_to_string(line_ids, ',') AS lines, array_to_string(stop_ids, ',') AS stops,
                            array_to_string(trip_ids, ',') AS trips, copy #>> '{names,l1}' AS line,
                            copy #>> '{calls,0,localTime}' AS time, jsonb_exists(copy, 'directions') AS directions
                        FROM subscription WHERE account_id = :account
                        """).param("account", account).query().singleRow();
        assertThat(row).containsEntry("lines", "l1").containsEntry("stops", "s1,s2").containsEntry("trips", "")
                .containsEntry("line", "Line \"one\"").containsEntry("time", "08:00")
                .containsEntry("directions", false);
    }

    @Test
    void listsTheNewestFirst() {
        for (int i = 0; i < 4; i++) {
            when(clock.instant()).thenReturn(NOW.plusSeconds(i == 3 ? -60 : i));
            subscriptions.subscribe(account, TargetKind.STOP, "t" + i);
        }
        assertThat(subscriptions.active(account)).extracting(Subscription::targetId)
                .containsExactly("t2", "t1", "t0", "t3");
    }

    @Test
    void theSameIdentifierOfTwoKindsIsTwoSubscriptions() {
        subscriptions.subscribe(account, TargetKind.STOP, "t1");
        subscriptions.subscribe(account, TargetKind.LINE, "t1");
        subscriptions.cancel(account, TargetKind.STOP, "t1");

        assertThat(subscriptions.active(account)).extracting(Subscription::kind).containsExactly(TargetKind.LINE);
    }

    @Test
    void cancelsAndCancelsAgain() {
        subscriptions.subscribe(account, TargetKind.LINE, "t1");
        when(clock.instant()).thenReturn(NOW.plusSeconds(60));
        subscriptions.cancel(account, TargetKind.LINE, "t1");
        when(clock.instant()).thenReturn(NOW.plusSeconds(120));
        subscriptions.cancel(account, TargetKind.LINE, "t1");
        subscriptions.cancel(account, TargetKind.LINE, "never");

        assertThat(subscriptions.active(account)).isEmpty();
        assertThat(jdbc.sql("SELECT cancelled_at FROM subscription WHERE account_id = :account")
                .param("account", account).query(OffsetDateTime.class).single().toInstant())
                .isEqualTo(NOW.plusSeconds(60));
    }

    @Test
    void aClockThatWentBackDoesNotStopCancelling() {
        subscriptions.subscribe(account, TargetKind.LINE, "t1");
        when(clock.instant()).thenReturn(NOW.minusSeconds(60));
        subscriptions.cancel(account, TargetKind.LINE, "t1");

        assertThat(subscriptions.active(account)).isEmpty();
    }

    @Test
    void subscribingAgainIsANewRowAndTheOldOneIsKept() {
        subscriptions.subscribe(account, TargetKind.LINE, "t1");
        subscriptions.cancel(account, TargetKind.LINE, "t1");
        when(clock.instant()).thenReturn(NOW.plusSeconds(60));

        assertThat(subscriptions.subscribe(account, TargetKind.LINE, "t1").created()).isTrue();
        assertThat(rows(account)).isEqualTo(2);
        assertThat(subscriptions.active(account)).singleElement()
                .extracting(Subscription::createdAt).isEqualTo(NOW.plusSeconds(60));
    }

    @ParameterizedTest
    @ValueSource(ints = {2, 10})
    void repeatedInSequenceIsOne(int times) {
        List<SubscriptionService.Result> results = new ArrayList<>();
        for (int i = 0; i < times; i++) {
            when(clock.instant()).thenReturn(NOW.plusSeconds(i));
            results.add(subscriptions.subscribe(account, TargetKind.LINE, "t1"));
        }
        assertThat(results).filteredOn(SubscriptionService.Result::created).hasSize(1);
        assertThat(results).extracting(SubscriptionService.Result::subscription).containsOnly(
                results.getFirst().subscription());
        assertThat(rows(account)).isEqualTo(1);
        verify(network, times(1)).find(any(), anyString());
    }

    @RepeatedTest(5)
    void repeatedAtOnceIsOne() throws Exception {
        for (int times : new int[] {2, 10}) {
            UUID passenger = UUID.randomUUID();
            List<SubscriptionService.Result> results = atOnce(times,
                    i -> subscriptions.subscribe(passenger, TargetKind.LINE, "t1"));
            assertThat(results).filteredOn(SubscriptionService.Result::created).hasSize(1);
            assertThat(rows(passenger)).isEqualTo(1);
        }
    }

    @Test
    void anActiveOneIsReturnedWithoutAskingCoreEvenWhenItIsDown() {
        subscriptions.subscribe(account, TargetKind.LINE, "t1");
        when(network.find(any(), anyString())).thenThrow(new NetworkUnavailableException("down"));

        assertThat(subscriptions.subscribe(account, TargetKind.LINE, "t1").created()).isFalse();
    }

    @Test
    void anUnknownTargetStoresNothing() {
        when(network.find(any(), anyString())).thenReturn(Optional.empty());

        assertRefused(ErrorCode.TARGET_NOT_FOUND);
        assertThat(rows(account)).isZero();
    }

    @Test
    void coreDownStoresNothing() {
        when(network.find(any(), anyString())).thenThrow(new NetworkUnavailableException("down"));

        assertRefused(ErrorCode.NETWORK_UNAVAILABLE);
        assertThat(rows(account)).isZero();
    }

    @Test
    void noConnectionIsHeldWhileCoreIsAsked() {
        AtomicInteger held = new AtomicInteger(-1);
        when(network.find(any(), anyString())).thenAnswer(call -> {
            held.set(dataSource.unwrap(HikariDataSource.class).getHikariPoolMXBean().getActiveConnections());
            return Optional.of(copy("t1"));
        });
        subscriptions.subscribe(account, TargetKind.LINE, "t1");

        assertThat(held).hasValue(0);
    }

    @Test
    void cancellingBetweenTheConflictAndTheSecondReadingSubscribesAgain() {
        AtomicInteger adds = new AtomicInteger();
        doAnswer(call -> {
            if (adds.getAndIncrement() > 0) {
                return call.callRealMethod();
            }
            // Another request of the same passenger is faster, and is cancelled before this one reads again.
            insertedByAnother();
            Object added = call.callRealMethod();
            repository.cancel(account, TargetKind.LINE, "t1", NOW);
            return added;
        }).when(repository).add(any(), any(), any());

        assertThat(subscriptions.subscribe(account, TargetKind.LINE, "t1").created()).isTrue();
        assertThat(adds).hasValue(2);
        assertThat(rows(account)).isEqualTo(2);
        assertThat(subscriptions.active(account)).hasSize(1);
        verify(network, times(1)).find(any(), anyString());
    }

    @Test
    void givesUpAfterThreeConflictsThatVanish() {
        AtomicInteger adds = new AtomicInteger();
        doAnswer(call -> {
            adds.incrementAndGet();
            return false;
        }).when(repository).add(any(), any(), any());

        assertRefused(ErrorCode.SERVICE_UNAVAILABLE);
        assertThat(adds).hasValue(3);
    }

    @RepeatedTest(10)
    void subscribingAndCancellingAtOnceNeverLeavesTwoActive() throws Exception {
        List<Object> outcomes = atOnce(20, i -> {
            if (i % 2 == 0) {
                subscriptions.cancel(account, TargetKind.LINE, "t1");
                return "cancelled";
            }
            try {
                return subscriptions.subscribe(account, TargetKind.LINE, "t1").subscription().targetId();
            } catch (ApiException e) {
                assertThat(e.code()).isEqualTo(ErrorCode.SERVICE_UNAVAILABLE);
                return "unavailable";
            }
        });
        assertThat(outcomes).hasSize(20);
        assertThat(subscriptions.active(account)).hasSizeLessThanOrEqualTo(1);
        subscriptions.cancel(account, TargetKind.LINE, "t1");
        assertThat(subscriptions.active(account)).isEmpty();
    }

    @RepeatedTest(5)
    void manyTargetsAtOnceAreAllKept() throws Exception {
        atOnce(20, i -> subscriptions.subscribe(account, TargetKind.values()[i % 3], "t" + i % 10));

        assertThat(rows(account)).isEqualTo(20);
    }

    @Test
    void twoPassengersAreIndependent() throws Exception {
        atOnce(10, i -> subscriptions.subscribe(i % 2 == 0 ? account : other, TargetKind.LINE, "t1"));
        assertThat(rows(account)).isEqualTo(1);
        assertThat(rows(other)).isEqualTo(1);

        subscriptions.cancel(other, TargetKind.LINE, "t1");
        assertThat(subscriptions.active(account)).hasSize(1);
        assertThat(subscriptions.active(other)).isEmpty();
    }

    @Test
    void anUnstorableIdentifierIsUnknownWithoutAnError() {
        when(network.find(any(), anyString())).thenReturn(Optional.empty());
        String tooLong = "x".repeat(10_000);

        assertThatThrownBy(() -> subscriptions.subscribe(account, TargetKind.LINE, tooLong))
                .isInstanceOfSatisfying(ApiException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.TARGET_NOT_FOUND));
        subscriptions.cancel(account, TargetKind.LINE, tooLong);
        verify(repository, never()).add(any(), any(), any());
    }

    private void insertedByAnother() {
        jdbc.sql("""
                        INSERT INTO subscription (id, account_id, kind, target_id, label, line_ids, stop_ids, trip_ids,
                            copy, created_at)
                        VALUES (gen_random_uuid(), :account, 'LINE', 't1', 'Name', '{}', '{}', '{}', '{}', :at)
                        """).param("account", account)
                .param("at", OffsetDateTime.ofInstant(NOW, ZoneOffset.UTC)).update();
    }

    private void assertRefused(ErrorCode code) {
        assertThatThrownBy(() -> subscriptions.subscribe(account, TargetKind.LINE, "t1"))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo(code));
    }

    private int rows(UUID passenger) {
        return jdbc.sql("SELECT count(*) FROM subscription WHERE account_id = :account").param("account", passenger)
                .query(Integer.class).single();
    }

    private static TargetCopy copy(String id) {
        return new TargetCopy("Name of " + id, List.of("l1"), List.of("s1", "s2"), List.of(), new TargetCopy.Copy(
                Map.of("l1", "Line \"one\""), List.of(new TargetCopy.DirectionName("l1", "out", "A → B")), null,
                "l1", "out", "WEEKDAY", List.of(new TargetCopy.Call("s1", "08:00", 0))));
    }

    /** One numbered piece of work. */
    private interface Work<T> {
        T run(int number) throws Exception;
    }

    private static <T> List<T> atOnce(int times, Work<? extends T> work) throws Exception {
        CyclicBarrier start = new CyclicBarrier(times);
        List<Callable<T>> calls = new ArrayList<>();
        for (int i = 0; i < times; i++) {
            int number = i;
            calls.add(() -> {
                start.await();
                return work.run(number);
            });
        }
        List<T> results = new ArrayList<>();
        try (ExecutorService threads = Executors.newFixedThreadPool(times)) {
            for (Future<T> result : threads.invokeAll(calls)) {
                results.add(result.get());
            }
        } catch (ExecutionException e) {
            throw new AssertionError("a concurrent call failed", e.getCause());
        }
        return results;
    }
}
