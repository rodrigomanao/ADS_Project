package metro.core.disruptions;

import static metro.core.disruptions.DisruptionTestSupport.lineDelay;
import static metro.core.disruptions.DisruptionTestSupport.lineDiversion;
import static metro.core.disruptions.DisruptionTestSupport.stop;
import static metro.core.disruptions.DisruptionTestSupport.tripCancellation;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import metro.core.disruptions.DisruptionTestSupport.Draft;
import metro.core.security.ApiException;
import metro.core.security.ErrorCode;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** 004 T012: closing and listing (FR-008, FR-009, FR-021; SC-003; P-06), on PostgreSQL. */
class CloseDisruptionTest {

    private static DisruptionTestSupport support;

    @BeforeAll
    static void start() {
        support = new DisruptionTestSupport();
    }

    @BeforeEach
    void clean() {
        support.jdbc.sql("TRUNCATE disruption, disruption_stop, disruption_request, outbox_event").update();
        support.clock.set("2026-12-03T09:40:00Z");
    }

    @Test
    void upcomingIsClosedWithAuthorAndTimeAndNoEvent() {
        Disruption recorded = create(lineDiversion());
        UUID closer = support.account("Rui Staff");
        support.clock.set("2026-12-03T09:50:00.123456789Z");

        Disruption closed = support.service.close(closer, recorded.id());

        assertThat(closed.closedBy()).isEqualTo("Rui Staff");
        assertThat(closed.closedAt()).isEqualTo("2026-12-03T09:50:00.123456Z");
        assertThat(closed.state(support.clock.instant())).isEqualTo(DisruptionState.CLOSED);
        assertThat(closed).usingRecursiveComparison().ignoringFields("closedBy", "closedAt").isEqualTo(recorded);
        assertThat(support.count("outbox_event")).isEqualTo(1);
        assertThat(support.count("disruption_stop")).isEqualTo(2);
    }

    @Test
    void activeIsClosedUntilJustBeforeItsEnd() {
        Disruption recorded = create(lineDelay());
        support.clock.set("2026-12-03T11:59:59.999999Z");

        assertThat(close(recorded.id()).closedAt()).isEqualTo("2026-12-03T11:59:59.999999Z");
    }

    @Test
    void endedIsNotClosedExactlyAtItsEndNorLater() {
        Disruption recorded = create(lineDelay());
        for (String time : List.of("2026-12-03T12:00:00Z", "2026-12-04T12:00:00Z")) {
            support.clock.set(time);
            assertThat(refusal(recorded.id())).isEqualTo(ErrorCode.DISRUPTION_ENDED);
        }
        assertThat(support.service.list()).containsExactly(recorded);
    }

    @Test
    void repetitionKeepsTheFirstClosureEvenAfterTheEnd() {
        Disruption recorded = create(lineDelay());
        Disruption first = close(recorded.id());
        UUID other = support.account("Rui Staff");
        support.clock.set("2026-12-03T10:30:00Z");
        assertThat(support.service.close(other, recorded.id())).isEqualTo(first);

        support.clock.set("2026-12-04T10:30:00Z");
        assertThat(support.service.close(other, recorded.id())).isEqualTo(first);
        assertThat(support.service.list()).containsExactly(first);
    }

    @Test
    void tenAtOnceByDifferentAccountsKeepOneClosure() throws Exception {
        Disruption recorded = create(lineDelay());
        CountDownLatch go = new CountDownLatch(1);
        List<Future<Disruption>> calls = new ArrayList<>();
        try (ExecutorService threads = Executors.newFixedThreadPool(10)) {
            for (int i = 0; i < 10; i++) {
                UUID closer = support.account("Staff " + i);
                calls.add(threads.submit(() -> {
                    go.await();
                    return support.service.close(closer, recorded.id());
                }));
            }
            go.countDown();
            List<Disruption> answers = new ArrayList<>();
            for (Future<Disruption> call : calls) {
                answers.add(call.get(30, TimeUnit.SECONDS));
            }
            assertThat(answers).containsOnly(support.service.list().getFirst());
            assertThat(answers.getFirst().closedBy()).startsWith("Staff ");
        }
    }

    /** The other closure is not committed yet when this one arrives; the end passes meanwhile. */
    @Test
    void closureThatWaitsForAnotherGetsItsResult() throws Exception {
        Disruption recorded = create(lineDelay());
        UUID other = support.account("Rui Staff");
        try (ExecutorService threads = Executors.newSingleThreadExecutor()) {
            Future<Disruption> waiting = support.transactions.execute(status -> {
                support.service.close(support.staff, recorded.id());
                Future<Disruption> second = threads.submit(() -> support.service.close(other, recorded.id()));
                support.awaitBlocked(second);
                support.clock.set("2026-12-03T12:00:00Z");
                return second;
            });

            assertThat(waiting.get(30, TimeUnit.SECONDS).closedBy()).isEqualTo("Ana Staff");
        }
    }

    @Test
    void unknownDisruptionIsNotFound() {
        assertThat(refusal(UUID.randomUUID())).isEqualTo(ErrorCode.DISRUPTION_NOT_FOUND);
    }

    @Test
    void unknownAccountIsNotSignedIn() {
        Disruption recorded = create(lineDelay());

        ApiException refusal = catchThrowableOfType(ApiException.class,
                () -> support.service.close(UUID.randomUUID(), recorded.id()));

        assertThat(refusal.code()).isEqualTo(ErrorCode.UNAUTHENTICATED);
        assertThat(support.service.list()).containsExactly(recorded);
    }

    @Test
    void listHasEveryStateNewestFirst() {
        Disruption ended = create(lineDelay().period("08:00", "09:45"));
        support.clock.set("2026-12-03T09:41:00Z");
        Disruption closed = create(lineDiversion());
        support.clock.set("2026-12-03T09:42:00Z");
        Disruption active = create(stop().period("08:00", "12:00"));
        support.clock.set("2026-12-03T09:43:00Z");
        Disruption upcoming = create(tripCancellation());
        closed = close(closed.id());
        support.clock.set("2026-12-03T09:45:00Z");

        List<Disruption> all = support.service.list();

        assertThat(all).containsExactly(upcoming, active, closed, ended);
        assertThat(all).extracting(disruption -> disruption.state(support.clock.instant())).containsExactly(
                DisruptionState.UPCOMING, DisruptionState.ACTIVE, DisruptionState.CLOSED, DisruptionState.ENDED);
        assertThat(all).extracting(Disruption::createdBy).containsOnly("Ana Staff");
    }

    private static Disruption create(Draft draft) {
        return support.service.create(support.staff, draft.build()).disruption();
    }

    private static Disruption close(UUID id) {
        return support.service.close(support.staff, id);
    }

    private static ErrorCode refusal(UUID id) {
        ApiException refusal = catchThrowableOfType(ApiException.class, () -> close(id));
        assertThat(refusal).isNotNull();
        return refusal.code();
    }
}
