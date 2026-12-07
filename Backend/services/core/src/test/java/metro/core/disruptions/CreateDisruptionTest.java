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

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
import metro.core.disruptions.DisruptionTestSupport.Draft;
import metro.core.security.ApiError;
import metro.core.security.ApiException;
import metro.core.security.ErrorCode;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** 004 T009: recording (FR-001 to FR-006, FR-018; SC-004), on PostgreSQL with the official timetables. */
class CreateDisruptionTest {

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

    static Stream<Arguments> valid() {
        return Stream.of(
                Arguments.of("delay of a line", lineDelay()),
                Arguments.of("delay of a trip", tripCancellation().type(DisruptionType.DELAY).delay(180)),
                Arguments.of("cancellation of a line", lineDelay().type(DisruptionType.CANCELLATION).delay(null)),
                Arguments.of("cancellation of a trip", tripCancellation().notice("No driver.")),
                Arguments.of("diversion of a line", lineDiversion()),
                Arguments.of("diversion of a trip", lineDiversion().scope(DisruptionScope.TRIP).line(null)
                        .period(null, null).trip(LATE_TRIP, DATE)),
                Arguments.of("stop", stop()),
                Arguments.of("notice of 500 characters, some of them two units long",
                        stop().notice("🚌".repeat(500))),
                Arguments.of("no affected stops given as an empty list", lineDelay().stops()));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource
    void valid(String name, Draft draft) {
        DisruptionService.Result result = support.service.create(support.staff, draft.build());

        assertThat(result.created()).isTrue();
        Disruption stored = result.disruption();
        assertThat(stored.type()).isEqualTo(draft.type());
        assertThat(stored.scope()).isEqualTo(draft.scope());
        assertThat(stored.lineId()).isEqualTo(draft.scope() == DisruptionScope.STOP ? null : "line-1");
        assertThat(stored.tripId()).isEqualTo(draft.tripId());
        assertThat(stored.serviceDate()).isEqualTo(draft.serviceDate());
        assertThat(stored.stopId()).isEqualTo(draft.stopId());
        assertThat(stored.delayMinutes()).isEqualTo(draft.delay());
        assertThat(stored.notice()).isEqualTo(draft.notice());
        assertThat(stored.affectedStopIds()).containsExactlyInAnyOrderElementsOf(
                draft.stopIds() == null ? List.of() : draft.stopIds());
        assertThat(stored.createdBy()).isEqualTo("Ana Staff");
        assertThat(stored.createdAt()).isEqualTo("2026-12-03T09:40:00Z");
        assertThat(stored.closedAt()).isNull();
        assertThat(support.service.list()).containsExactly(stored);
        assertThat(support.count("disruption")).isEqualTo(1);
        assertThat(support.count("outbox_event")).isEqualTo(1);
    }

    @Test
    void linePeriodIsLisbonTimeAndKeptAsSent() {
        support.clock.set("2027-06-30T10:00:00Z");
        Disruption stored = create(lineDelay().period("2027-07-01T10:00", "2027-07-01T12:00"));

        assertThat(stored.periodStart()).isEqualTo("2027-07-01T09:00:00Z");
        assertThat(stored.periodEnd()).isEqualTo("2027-07-01T11:00:00Z");
        assertThat(stored.localStart()).isEqualTo(LocalDateTime.parse("2027-07-01T10:00"));
        assertThat(stored.localEnd()).isEqualTo(LocalDateTime.parse("2027-07-01T12:00"));
    }

    @Test
    void repeatedAutumnTimeIsTheFirstOne() {
        support.clock.set("2026-10-01T00:00:00Z");

        Disruption stored = create(lineDelay().period("2026-10-25T01:30", "2026-10-25T02:00"));

        assertThat(stored.periodStart()).isEqualTo("2026-10-25T00:30:00Z");
        assertThat(stored.periodEnd()).isEqualTo("2026-10-25T02:00:00Z");
    }

    /** A-09. */
    @Test
    void tripPeriodFollowsFromTheTripAfterMidnightToo() {
        Disruption stored = create(tripCancellation());

        assertThat(stored.periodStart()).isEqualTo("2026-12-03T23:50:00Z");
        assertThat(stored.periodEnd()).isEqualTo("2026-12-04T00:55:32Z");
        assertThat(stored.localStart()).isNull();
        assertThat(stored.localEnd()).isNull();
    }

    /** A-04: it may have started, it may not have ended. */
    @Test
    void periodThatStartedIsAcceptedAndOneThatEndedIsNot() {
        assertThat(create(lineDelay().period("08:00", "09:41")).state(support.clock.instant()))
                .isEqualTo(DisruptionState.ACTIVE);
        refused(lineDelay().period("08:00", "09:40"), "periodEnd");

        support.clock.set("2026-12-04T00:55:31Z");
        create(tripCancellation());
        support.clock.set("2026-12-04T00:55:32Z");
        refused(tripCancellation(), "serviceDate");
    }

    @Test
    void noticeAndStopsAreNormalised() {
        Disruption stored = create(lineDiversion().notice("  Road works.\n ")
                .stops("stop-mercado", "stop-camara", "stop-mercado"));

        assertThat(stored.notice()).isEqualTo("Road works.");
        assertThat(stored.affectedStopIds()).containsExactly("stop-camara", "stop-mercado");
        assertThat(create(stop().notice("  ")).notice()).isNull();
    }

    static Stream<Arguments> refused() {
        Draft trip = tripCancellation();
        return Stream.of(
                Arguments.of("no key", lineDelay().key(null), "requestId"),
                Arguments.of("no type", lineDelay().type(null), "type"),
                Arguments.of("no scope", lineDelay().scope(null), "scope"),
                Arguments.of("delay of a stop", stop().type(DisruptionType.DELAY).delay(5), "scope"),
                Arguments.of("cancellation of a stop", stop().type(DisruptionType.CANCELLATION), "scope"),
                Arguments.of("diversion of a stop", stop().type(DisruptionType.DIVERSION).notice("x"), "scope"),
                Arguments.of("stop type on a line", lineDelay().type(DisruptionType.STOP).delay(null), "scope"),
                Arguments.of("line missing", lineDelay().line(null), "lineId"),
                Arguments.of("line blank", lineDelay().line(" "), "lineId"),
                Arguments.of("line unknown", lineDelay().line("line-9"), "lineId"),
                Arguments.of("line with trip", lineDelay().trip(TRIP, null), "tripId"),
                Arguments.of("line with date", lineDelay().trip(null, DATE), "serviceDate"),
                Arguments.of("line with stop", lineDelay().stop("stop-mercado"), "stopId"),
                Arguments.of("trip missing", trip.trip(null, DATE), "tripId"),
                Arguments.of("trip unknown", trip.trip("trip-9", DATE), "tripId"),
                Arguments.of("date missing", trip.trip(TRIP, null), "serviceDate"),
                Arguments.of("trip on another category", trip.trip(TRIP, LocalDate.parse("2026-12-05")),
                        "serviceDate"),
                Arguments.of("trip on a holiday", trip.trip(TRIP, LocalDate.parse("2026-12-08")), "serviceDate"),
                Arguments.of("date out of range", trip.trip(TRIP, LocalDate.of(10000, 1, 3)), "serviceDate"),
                Arguments.of("trip with line", trip.line("line-1"), "lineId"),
                Arguments.of("trip with start", trip.period("10:00", null), "periodStart"),
                Arguments.of("trip with end", trip.period(null, "12:00"), "periodEnd"),
                Arguments.of("stop missing", stop().stop(null), "stopId"),
                Arguments.of("stop unknown", stop().stop("stop-9"), "stopId"),
                Arguments.of("stop with line", stop().line("line-1"), "lineId"),
                Arguments.of("start missing", lineDelay().period(null, "12:00"), "periodStart"),
                Arguments.of("end missing", lineDelay().period("10:00", null), "periodEnd"),
                Arguments.of("end at start", lineDelay().period("10:00", "10:00"), "periodEnd"),
                Arguments.of("end before start", lineDelay().period("10:00", "09:59"), "periodEnd"),
                Arguments.of("start that does not exist",
                        lineDelay().period("2027-03-28T01:30", "2027-03-28T03:00"), "periodStart"),
                Arguments.of("end that does not exist",
                        lineDelay().period("2027-03-28T00:30", "2027-03-28T01:30"), "periodEnd"),
                Arguments.of("end out of range", lineDelay().period("10:00", "+10000-01-01T00:00"), "periodEnd"),
                Arguments.of("start out of range", lineDelay().period("-0001-01-01T00:00", "12:00"), "periodStart"),
                Arguments.of("delay missing", lineDelay().delay(null), "delayMinutes"),
                Arguments.of("delay of 0", lineDelay().delay(0), "delayMinutes"),
                Arguments.of("delay of 181", lineDelay().delay(181), "delayMinutes"),
                Arguments.of("cancellation with delay", trip.delay(5), "delayMinutes"),
                Arguments.of("diversion without notice", lineDiversion().notice(null), "notice"),
                Arguments.of("diversion with blank notice", lineDiversion().notice(" \n"), "notice"),
                Arguments.of("notice of 501", lineDelay().notice("n".repeat(501)), "notice"),
                Arguments.of("notice with a null character", lineDelay().notice("a\u0000b"), "notice"),
                Arguments.of("notice with half a character", lineDelay().notice("a\uD83D"), "notice"),
                Arguments.of("line with a null character", lineDelay().line("line-1\u0000"), "lineId"),
                Arguments.of("line id longer than its column", lineDelay().line("l".repeat(256)), "lineId"),
                Arguments.of("stop id longer than its column", stop().stop("s".repeat(256)), "stopId"),
                Arguments.of("affected stop id longer than its column",
                        lineDiversion().stops("s".repeat(256)), "affectedStopIds"),
                Arguments.of("diversion without stops", lineDiversion().stops((String[]) null), "affectedStopIds"),
                Arguments.of("diversion with no stop", lineDiversion().stops(), "affectedStopIds"),
                Arguments.of("diversion with an empty stop", lineDiversion().stops("stop-mercado", null),
                        "affectedStopIds"),
                Arguments.of("diversion with an unknown stop", lineDiversion().stops("stop-mercado", "stop-9"),
                        "affectedStopIds"),
                Arguments.of("diversion with a stop of another line", lineDiversion().stops("stop-coimbra-b"),
                        "affectedStopIds"),
                Arguments.of("diversion of a trip with a stop it does not call at",
                        lineDiversion().scope(DisruptionScope.TRIP).line(null).period(null, null)
                                .trip(LATE_TRIP, DATE).stops("stop-coimbra-b"), "affectedStopIds"),
                Arguments.of("delay with stops", lineDelay().stops("stop-mercado"), "affectedStopIds"));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource
    void refused(String name, Draft draft, String field) {
        refused(draft, field);

        assertThat(support.count("disruption")).isZero();
        assertThat(support.count("disruption_stop")).isZero();
        assertThat(support.count("disruption_request")).isZero();
        assertThat(support.count("outbox_event")).isZero();
    }

    @Test
    void everyWrongFieldIsIndicatedAtOnce() {
        ApiException refusal = refusal(lineDelay().line(null).delay(0).period("12:00", "10:00")
                .notice("n".repeat(501)));

        assertThat(refusal.fieldErrors()).extracting(ApiError.FieldMessage::field)
                .containsExactlyInAnyOrder("lineId", "delayMinutes", "periodEnd", "notice");
    }

    @Test
    void unknownAccountIsNotSignedIn() {
        ApiException refusal = catchThrowableOfType(ApiException.class,
                () -> support.service.create(UUID.randomUUID(), lineDelay().build()));

        assertThat(refusal.code()).isEqualTo(ErrorCode.UNAUTHENTICATED);
        assertThat(support.count("disruption")).isZero();
        assertThat(support.count("disruption_request")).isZero();
    }

    static Stream<Arguments> events() {
        return Stream.of(
                Arguments.of(lineDelay().notice("Road works."), Map.of("type", "DELAY", "scope", "LINE",
                        "lineId", "line-1", "periodStart", "2026-12-03T10:00:00Z",
                        "periodEnd", "2026-12-03T12:00:00Z", "delayMinutes", 10, "notice", "Road works.")),
                Arguments.of(tripCancellation(), Map.of("type", "CANCELLATION", "scope", "TRIP",
                        "lineId", "line-1", "directionId", "outbound", "tripId", LATE_TRIP,
                        "serviceDate", "2026-12-03", "periodStart", "2026-12-03T23:50:00Z",
                        "periodEnd", "2026-12-04T00:55:32Z")),
                Arguments.of(lineDiversion(), Map.of("type", "DIVERSION", "scope", "LINE", "lineId", "line-1",
                        "stopIds", List.of("stop-camara", "stop-mercado"), "periodStart", "2026-12-03T10:00:00Z",
                        "periodEnd", "2026-12-03T12:00:00Z", "notice", "Road works.")),
                Arguments.of(stop(), Map.of("type", "STOP", "scope", "STOP", "stopIds", List.of("stop-mercado"),
                        "periodStart", "2026-12-03T10:00:00Z", "periodEnd", "2026-12-03T12:00:00Z")));
    }

    /** disruption-created.md: exactly these fields, and nothing about the account. */
    @ParameterizedTest
    @MethodSource
    void events(Draft draft, Map<String, Object> expected) {
        Disruption stored = create(draft);

        Map<String, Object> row = support.jdbc.sql("SELECT * FROM outbox_event").query().singleRow();
        assertThat(row.get("routing_key")).isEqualTo("disruption.created.v1");
        assertThat(row.get("published_at")).isNull();
        JsonNode envelope = JsonMapper.builder().build().readTree((String) row.get("payload"));
        assertThat(envelope.propertyNames()).containsExactlyInAnyOrder("eventId", "eventType", "version",
                "occurredAt", "producer", "data");
        assertThat(envelope.get("eventId").asString()).isEqualTo(row.get("event_id").toString());
        assertThat(envelope.get("eventType").asString()).isEqualTo("DisruptionCreated");
        assertThat(envelope.get("version").intValue()).isEqualTo(1);
        assertThat(envelope.get("producer").asString()).isEqualTo("core");
        assertThat(Instant.parse(envelope.get("occurredAt").asString())).isEqualTo(stored.createdAt());
        Map<String, Object> all = new java.util.HashMap<>(expected);
        all.put("disruptionId", stored.id().toString());
        all.put("createdAt", "2026-12-03T09:40:00Z");
        assertThat(JsonMapper.builder().build().convertValue(envelope.get("data"), Map.class)).isEqualTo(all);
        assertThat((String) row.get("payload")).doesNotContain("Ana Staff", support.staff.toString());
    }

    private static Disruption create(Draft draft) {
        return support.service.create(support.staff, draft.build()).disruption();
    }

    private static void refused(Draft draft, String field) {
        ApiException refusal = refusal(draft);
        assertThat(refusal.code()).isEqualTo(ErrorCode.VALIDATION_FAILED);
        assertThat(refusal.fieldErrors()).extracting(ApiError.FieldMessage::field).containsExactly(field);
    }

    private static ApiException refusal(Draft draft) {
        ApiException refusal = catchThrowableOfType(ApiException.class,
                () -> support.service.create(support.staff, draft.build()));
        assertThat(refusal).isNotNull();
        return refusal;
    }
}
