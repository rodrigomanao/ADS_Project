package metro.core.disruptions;

import static metro.core.disruptions.DisruptionTestSupport.DATE;
import static metro.core.disruptions.DisruptionTestSupport.LATE_TRIP;
import static metro.core.disruptions.DisruptionTestSupport.TRIP;
import static metro.core.disruptions.DisruptionTestSupport.lineDelay;
import static metro.core.disruptions.DisruptionTestSupport.lineDiversion;
import static metro.core.disruptions.DisruptionTestSupport.stop;
import static metro.core.disruptions.DisruptionTestSupport.tripCancellation;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;
import metro.core.disruptions.DisruptionTestSupport.Draft;
import metro.core.security.ApiError;
import metro.core.security.ApiException;
import metro.core.security.ErrorCode;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;

/** 004 T011: one request key records one disruption (FR-007; SC-002; P-05), on PostgreSQL. */
class CreateRepetitionTest {

    private static DisruptionTestSupport support;
    private static ExecutorService threads;

    @BeforeAll
    static void start() {
        support = new DisruptionTestSupport();
        threads = Executors.newCachedThreadPool();
    }

    @AfterAll
    static void stopThreads() {
        threads.shutdownNow();
    }

    @BeforeEach
    void clean() {
        support.jdbc.sql("TRUNCATE disruption, disruption_stop, disruption_request, outbox_event").update();
        support.jdbc.sql("UPDATE timetable_version SET effective_to = NULL").update();
        support.clock.set("2026-12-03T09:40:00Z");
    }

    @ParameterizedTest
    @ValueSource(ints = {2, 10})
    void repetitionsInSequenceRecordOne(int times) {
        Draft draft = lineDelay();
        List<DisruptionService.Result> results = new ArrayList<>();
        for (int i = 0; i < times; i++) {
            results.add(create(draft));
        }

        onlyOne(results);
        assertThat(results.getFirst().created()).isTrue();
    }

    @ParameterizedTest
    @ValueSource(ints = {2, 10})
    void repetitionsAtOnceRecordOne(int times) throws Exception {
        Draft draft = lineDiversion();
        CountDownLatch go = new CountDownLatch(1);
        List<Future<DisruptionService.Result>> calls = new ArrayList<>();
        for (int i = 0; i < times; i++) {
            calls.add(threads.submit(() -> {
                go.await();
                return create(draft);
            }));
        }
        go.countDown();

        List<DisruptionService.Result> results = new ArrayList<>();
        for (Future<DisruptionService.Result> call : calls) {
            results.add(call.get(30, TimeUnit.SECONDS));
        }
        onlyOne(results);
    }

    static Stream<Arguments> otherContent() {
        Draft line = lineDelay();
        Draft diversion = lineDiversion();
        return Stream.of(
                Arguments.of("type", line, line.type(DisruptionType.CANCELLATION).delay(null)),
                Arguments.of("scope", line.type(DisruptionType.CANCELLATION).delay(null), tripCancellation()),
                Arguments.of("line", line, line.line("line-2")),
                Arguments.of("start", line, line.period("10:01", "12:00")),
                Arguments.of("end", line, line.period("10:00", "12:01")),
                Arguments.of("delay", line, line.delay(11)),
                Arguments.of("notice", line, line.notice("New.")),
                Arguments.of("no notice", line.notice("Old."), line),
                Arguments.of("stops", diversion, diversion.stops("stop-mercado")),
                Arguments.of("more stops", diversion.stops("stop-mercado"), diversion),
                Arguments.of("stop", stop(), stop().stop("stop-camara")),
                Arguments.of("trip", tripCancellation(), tripCancellation().trip(TRIP, DATE)),
                Arguments.of("date", tripCancellation(),
                        tripCancellation().trip(LATE_TRIP, LocalDate.parse("2026-12-04"))));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource
    void otherContent(String field, Draft first, Draft second) {
        Disruption recorded = create(first).disruption();

        assertThat(refusal(second.key(first.requestId())).code()).isEqualTo(ErrorCode.DISRUPTION_REQUEST_REUSED);
        assertThat(support.service.list()).containsExactly(recorded);
        assertThat(support.count("outbox_event")).isEqualTo(1);
    }

    @Test
    void sameContentWrittenDifferentlyIsARepetition() {
        Draft draft = lineDiversion();

        onlyOne(List.of(create(draft), create(draft.notice("  Road works. ").stops("stop-camara", "stop-mercado",
                "stop-camara"))));
    }

    @Test
    void keyBelongsToItsAccount() {
        Draft draft = lineDelay();
        UUID other = support.account("Rui Staff");

        Disruption first = create(draft).disruption();
        DisruptionService.Result second = support.service.create(other, draft.build());

        assertThat(second.created()).isTrue();
        assertThat(second.disruption().id()).isNotEqualTo(first.id());
        assertThat(second.disruption().createdBy()).isEqualTo("Rui Staff");
        assertThat(support.count("disruption")).isEqualTo(2);
    }

    @Test
    void repetitionAfterThePeriodEndedGivesTheFirstOneEnded() {
        Draft draft = lineDelay();
        DisruptionService.Result first = create(draft);
        support.clock.set("2026-12-03T12:00:00Z");
        DisruptionService.Result again = create(draft);

        onlyOne(List.of(first, again));
        assertThat(again.disruption().state(support.clock.instant())).isEqualTo(DisruptionState.ENDED);
    }

    @Test
    void repetitionAfterTheClosureGivesTheFirstOneClosed() {
        Draft draft = lineDelay();
        Disruption first = create(draft).disruption();
        close(first.id());

        DisruptionService.Result again = create(draft);

        assertThat(again.created()).isFalse();
        assertThat(again.disruption().id()).isEqualTo(first.id());
        assertThat(again.disruption().closedAt()).isNotNull();
        assertThat(support.count("outbox_event")).isEqualTo(1);
    }

    @Test
    void repetitionAfterTheVersionOfTheTripEndedGivesTheFirstOne() {
        Draft draft = tripCancellation();
        DisruptionService.Result first = create(draft);
        support.jdbc.sql("UPDATE timetable_version SET effective_to = DATE '2026-12-01'").update();

        onlyOne(List.of(first, create(draft)));
        assertThat(refusal(tripCancellation()).code()).isEqualTo(ErrorCode.VALIDATION_FAILED);
    }

    @Test
    void refusedKeyCanBeUsedAgain() {
        Draft draft = lineDelay();
        refusal(draft.line("line-9"));
        refusal(draft.period("08:00", "09:00"));

        assertThat(create(draft).created()).isTrue();
    }

    /** The first is not committed yet, and its period ends while the repetition waits: never a refusal. */
    @Test
    void repetitionWaitsForTheFirstEvenIfThePeriodEndsMeanwhile() throws Exception {
        Draft draft = lineDelay();
        Future<DisruptionService.Result> waiting = repeatWhileOpen(draft, draft, true,
                () -> support.clock.set("2026-12-03T12:00:00Z"));

        DisruptionService.Result result = waiting.get(30, TimeUnit.SECONDS);
        assertThat(result.created()).isFalse();
        assertThat(result.disruption()).isEqualTo(support.service.list().getFirst());
        assertThat(support.count("disruption")).isEqualTo(1);
        assertThat(support.count("outbox_event")).isEqualTo(1);
    }

    @Test
    void otherContentWaitsForTheFirstAndIsRefused() throws Exception {
        Draft draft = lineDelay();
        Future<DisruptionService.Result> waiting = repeatWhileOpen(draft, draft.delay(20), true, () -> { });

        ExecutionException failure = catchThrowableOfType(ExecutionException.class,
                () -> waiting.get(30, TimeUnit.SECONDS));
        assertThat(((ApiException) failure.getCause()).code()).isEqualTo(ErrorCode.DISRUPTION_REQUEST_REUSED);
        assertThat(support.count("disruption")).isEqualTo(1);
    }

    @Test
    void firstThatRollsBackLeavesTheRepetitionToBeRecorded() throws Exception {
        Draft draft = lineDelay();
        Future<DisruptionService.Result> waiting = repeatWhileOpen(draft, draft, false, () -> { });

        assertThat(waiting.get(30, TimeUnit.SECONDS).created()).isTrue();
        assertThat(support.count("disruption")).isEqualTo(1);
        assertThat(support.count("outbox_event")).isEqualTo(1);
    }

    /** Judged by itself, at the time it stops waiting. */
    @Test
    void firstThatRollsBackAfterThePeriodEndedLeavesTheRepetitionRefused() throws Exception {
        Draft draft = lineDelay();
        Future<DisruptionService.Result> waiting = repeatWhileOpen(draft, draft, false,
                () -> support.clock.set("2026-12-03T12:00:00Z"));

        ExecutionException failure = catchThrowableOfType(ExecutionException.class,
                () -> waiting.get(30, TimeUnit.SECONDS));
        assertThat(((ApiException) failure.getCause()).fieldErrors()).extracting(ApiError.FieldMessage::field)
                .containsExactly("periodEnd");
        assertThat(support.count("disruption")).isZero();
        assertThat(support.count("disruption_request")).isZero();
        assertThat(support.count("outbox_event")).isZero();
    }

    /** The closure takes effect with the first request, while the repetition waits. */
    @Test
    void closureBetweenTheFirstAndItsRepetitionIsReturned() throws Exception {
        Draft draft = lineDelay();
        Future<DisruptionService.Result> waiting = repeatWhileOpen(draft, draft, true,
                () -> close(support.service.list().getFirst().id()));

        DisruptionService.Result result = waiting.get(30, TimeUnit.SECONDS);
        assertThat(result.created()).isFalse();
        assertThat(result.disruption().closedBy()).isEqualTo("Ana Staff");
        assertThat(support.count("outbox_event")).isEqualTo(1);
    }

    /**
     * Records the first request in a transaction kept open, starts the second, checks that it waits, runs the
     * change inside the open transaction, then commits or rolls back.
     */
    private static Future<DisruptionService.Result> repeatWhileOpen(Draft first, Draft second, boolean commit,
            Runnable meanwhile) {
        return support.transactions.execute(status -> {
            assertThat(create(first).created()).isTrue();
            Future<DisruptionService.Result> repetition =
                    CompletableFuture.supplyAsync(() -> create(second), threads);
            support.awaitBlocked(repetition);
            meanwhile.run();
            if (!commit) {
                status.setRollbackOnly();
            }
            return repetition;
        });
    }

    private static void close(UUID id) {
        support.jdbc.sql("UPDATE disruption SET closed_by = :by, closed_at = created_at WHERE id = :id")
                .param("by", support.staff).param("id", id).update();
    }

    private static void onlyOne(List<DisruptionService.Result> results) {
        assertThat(results).extracting(result -> result.disruption().id()).containsOnly(
                results.getFirst().disruption().id());
        assertThat(results).filteredOn(DisruptionService.Result::created).hasSize(1);
        assertThat(support.count("disruption")).isEqualTo(1);
        assertThat(support.count("disruption_request")).isEqualTo(1);
        assertThat(support.count("outbox_event")).isEqualTo(1);
    }

    private static DisruptionService.Result create(Draft draft) {
        return support.service.create(support.staff, draft.build());
    }

    private static ApiException refusal(Draft draft) {
        ApiException refusal = catchThrowableOfType(ApiException.class, () -> create(draft));
        assertThat(refusal).isNotNull();
        return refusal;
    }
}
