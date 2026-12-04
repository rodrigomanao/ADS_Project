package metro.ticketing.validation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import metro.ticketing.ContainersSupport;
import metro.ticketing.occupancy.TripCatalogue;
import metro.ticketing.occupancy.TripCatalogue.ScheduledStop;
import metro.ticketing.occupancy.TripCatalogue.ScheduledTrip;
import metro.ticketing.security.ApiException;
import metro.ticketing.security.ErrorCode;
import metro.ticketing.tickets.Ticket;
import metro.ticketing.tickets.TicketRepository;
import metro.ticketing.tickets.TicketTypeCode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * 007 T010 and T013: validation against PostgreSQL and RabbitMQ, with core's timetables and the clock replaced
 * (FR-001 to FR-010; SC-001 to SC-004). Every test uses its own account, tickets and trips.
 */
@SpringBootTest
class ValidationFlowTest {

    private static final Instant NOW = Instant.parse("2026-12-03T10:00:00Z");
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 3);
    private static final Duration WAIT = Duration.ofSeconds(30);

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        ContainersSupport.register(registry);
    }

    @Autowired
    private ValidationService validations;

    @Autowired
    private TicketRepository tickets;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private JsonMapper json;

    @MockitoBean
    private Clock clock;

    @MockitoBean
    private TripCatalogue trips;

    private final UUID account = UUID.randomUUID();
    private volatile Instant now = NOW;
    private volatile boolean coreDown;

    @BeforeEach
    void prepare() {
        when(clock.instant()).thenAnswer(invocation -> now);
        // Every trip serves stops s-a and s-b in the morning, except a trip named "unknown-…", which does not run.
        when(trips.trip(anyString(), anyString(), any(), anyString())).thenAnswer(invocation -> {
            if (coreDown) {
                throw new TripCatalogue.CoreUnavailableException("down", null);
            }
            String tripId = invocation.getArgument(3);
            return tripId.startsWith("unknown") ? Optional.empty() : Optional.of(new ScheduledTrip(tripId, List.of(
                    new ScheduledStop("s-a", LocalTime.of(9, 50), 0),
                    new ScheduledStop("s-b", LocalTime.of(10, 20), 0))));
        });
        // 008 counts the boardings of every trip.
        when(trips.exists(anyString(), anyString(), any(), anyString())).thenReturn(true);
    }

    private Ticket buy(TicketTypeCode type, Instant boughtAt, Instant expiresAt) {
        Ticket ticket = new Ticket(UUID.randomUUID(), account, UUID.randomUUID(), type, type.name(), "conditions",
                150, false, boughtAt, expiresAt);
        assertThat(tickets.add(ticket)).isTrue();
        return ticket;
    }

    private Ticket single() {
        return buy(TicketTypeCode.SINGLE, NOW.minus(Duration.ofDays(1)), NOW.plus(Duration.ofDays(29)));
    }

    private Ticket pass() {
        return buy(TicketTypeCode.PASS_24H, NOW.minus(Duration.ofDays(1)), null);
    }

    private static ValidationRequest request(Ticket ticket, String tripId, String stopId) {
        return new ValidationRequest(UUID.randomUUID(), ticket.id(), "line-1", "outbound", tripId, stopId);
    }

    private ValidationService.Outcome validate(Ticket ticket, String tripId) {
        return validations.validate(account, request(ticket, tripId, "s-a"));
    }

    private static String trip() {
        return "t-" + UUID.randomUUID();
    }

    private String status(Ticket ticket) {
        return jdbc.sql("SELECT status FROM ticket WHERE id = :id").param("id", ticket.id()).query(String.class)
                .single();
    }

    private int rows(UUID requestId) {
        return jdbc.sql("SELECT count(*) FROM validation_attempt WHERE validation_request_id = :id")
                .param("id", requestId).query(Integer.class).single();
    }

    private int events(UUID ticketId) {
        return jdbc.sql("""
                        SELECT count(*) FROM outbox_event
                        WHERE routing_key = 'ticket.validated.v1' AND payload -> 'data' ->> 'ticketId' = :id
                        """).param("id", ticketId.toString()).query(Integer.class).single();
    }

    // --- US1: decisions (FR-001, FR-002, FR-006) ---

    @Test
    void anActiveSingleTicketIsAcceptedAndUsedUp() {
        Ticket ticket = single();

        ValidationService.Outcome outcome = validate(ticket, trip());

        assertThat(outcome.created()).isTrue();
        assertThat(outcome.attempt().result()).isEqualTo(ValidationResult.ACCEPTED);
        assertThat(outcome.attempt().reason()).isNull();
        assertThat(outcome.attempt().serviceDate()).isEqualTo(TODAY);
        assertThat(outcome.attempt().decidedAt()).isEqualTo(NOW);
        assertThat(status(ticket)).isEqualTo("USED");
        assertThat(jdbc.sql("SELECT status FROM ticket_state_change WHERE ticket_id = :id ORDER BY id")
                .param("id", ticket.id()).query(String.class).list()).containsExactly("ACTIVE", "USED");
    }

    @Test
    void aUsedSingleTicketIsRefusedOnAnyTrip() {
        Ticket ticket = single();
        validate(ticket, trip());

        ValidationService.Outcome second = validate(ticket, trip());

        assertThat(second.attempt().result()).isEqualTo(ValidationResult.REFUSED);
        assertThat(second.attempt().reason()).isEqualTo(Reason.TICKET_USED);
        assertThat(events(ticket.id())).isEqualTo(1);
    }

    @Test
    void aSingleTicketExpiresAtTheExactInstant() {
        Ticket expired = buy(TicketTypeCode.SINGLE, NOW.minus(Duration.ofDays(30)), NOW);
        Ticket justValid = buy(TicketTypeCode.SINGLE, NOW.minus(Duration.ofDays(30)), NOW.plusNanos(1000));

        assertThat(validate(expired, trip()).attempt().reason()).isEqualTo(Reason.TICKET_EXPIRED);
        assertThat(status(expired)).isEqualTo("ACTIVE");
        assertThat(validate(justValid, trip()).attempt().result()).isEqualTo(ValidationResult.ACCEPTED);
    }

    @Test
    void aPassStartsItsTwentyFourHoursAtItsFirstValidation() {
        Ticket pass = pass();

        ValidationService.Outcome first = validate(pass, trip());
        assertThat(first.attempt().result()).isEqualTo(ValidationResult.ACCEPTED);
        assertThat(first.ticketExpiresAt()).isEqualTo(NOW.plus(Duration.ofHours(24)));

        now = NOW.plus(Duration.ofHours(23));
        ValidationService.Outcome later = validate(pass, trip());
        assertThat(later.attempt().result()).isEqualTo(ValidationResult.ACCEPTED);
        assertThat(later.ticketExpiresAt()).isEqualTo(NOW.plus(Duration.ofHours(24)));
        assertThat(status(pass)).isEqualTo("ACTIVE");

        now = NOW.plus(Duration.ofHours(24));
        assertThat(validate(pass, trip()).attempt().reason()).isEqualTo(Reason.TICKET_EXPIRED);
    }

    @Test
    void aTicketIsNotAcceptedTwiceOnTheSameTrip() {
        Ticket pass = pass();
        String trip = trip();
        validate(pass, trip);

        ValidationService.Outcome again = validate(pass, trip);

        assertThat(again.attempt().reason()).isEqualTo(Reason.ALREADY_VALIDATED_ON_TRIP);
        assertThat(validate(pass, trip()).attempt().result()).isEqualTo(ValidationResult.ACCEPTED);
    }

    @Test
    void aTicketOfAnotherAccountIsNotFound() {
        Ticket ticket = single();

        ValidationService.Outcome outcome = validations.validate(UUID.randomUUID(), request(ticket, trip(), "s-a"));

        assertThat(outcome.attempt().reason()).isEqualTo(Reason.TICKET_NOT_FOUND);
        assertThat(outcome.attempt().ticketType()).isNull();
        assertThat(status(ticket)).isEqualTo("ACTIVE");
    }

    @Test
    void theTripAndTheStopAreCheckedInCoresTimetable() {
        Ticket ticket = single();

        assertThat(validate(ticket, "unknown-1").attempt().reason()).isEqualTo(Reason.TRIP_NOT_SCHEDULED);
        assertThat(validations.validate(account, request(ticket, trip(), "s-z")).attempt().reason())
                .isEqualTo(Reason.STOP_NOT_ON_TRIP);
        assertThat(status(ticket)).isEqualTo("ACTIVE");
        assertThat(events(ticket.id())).isZero();
    }

    @Test
    void theOrderOfTheReasonsDecidesWhenSeveralApply() {
        Ticket used = single();
        validate(used, trip());

        // A missing ticket comes before an unknown trip; an unknown trip before a used ticket.
        assertThat(validations.validate(UUID.randomUUID(), request(used, "unknown-2", "s-a")).attempt().reason())
                .isEqualTo(Reason.TICKET_NOT_FOUND);
        assertThat(validate(used, "unknown-2").attempt().reason()).isEqualTo(Reason.TRIP_NOT_SCHEDULED);
    }

    @Test
    void whenCoreIsDownTheAttemptIsRefusedAndTheTicketIsKept() {
        Ticket ticket = single();
        coreDown = true;

        ValidationService.Outcome outcome = validate(ticket, trip());

        assertThat(outcome.attempt().reason()).isEqualTo(Reason.TRIP_CHECK_UNAVAILABLE);
        assertThat(status(ticket)).isEqualTo("ACTIVE");
        coreDown = false;
        assertThat(validate(ticket, trip()).attempt().result()).isEqualTo(ValidationResult.ACCEPTED);
    }

    @Test
    void aTripAfterMidnightKeepsItsServiceDay() {
        Ticket ticket = single();
        now = Instant.parse("2026-12-04T00:10:00Z");
        when(trips.trip(anyString(), anyString(), any(), anyString())).thenAnswer(invocation -> Optional.of(
                new ScheduledTrip(invocation.getArgument(3), List.of(new ScheduledStop("s-a", LocalTime.of(23, 50), 0),
                        new ScheduledStop("s-b", LocalTime.of(0, 20), 1)))));

        assertThat(validate(ticket, trip()).attempt().serviceDate()).isEqualTo(TODAY);
    }

    // --- FR-005, FR-007: repetition and concurrency ---

    @ParameterizedTest
    @ValueSource(ints = {2, 10})
    void aRepeatedRequestGetsItsFirstDecisionOnce(int times) {
        Ticket ticket = single();
        ValidationRequest request = request(ticket, trip(), "s-a");

        ValidationService.Outcome first = validations.validate(account, request);
        for (int i = 1; i < times; i++) {
            now = NOW.plusSeconds(i);
            ValidationService.Outcome again = validations.validate(account, request);
            assertThat(again.created()).isFalse();
            assertThat(again.attempt()).isEqualTo(first.attempt());
        }
        assertThat(rows(request.validationRequestId())).isEqualTo(1);
        assertThat(events(ticket.id())).isEqualTo(1);
    }

    @ParameterizedTest
    @ValueSource(ints = {2, 10})
    void aRequestSentSeveralTimesAtOnceIsDecidedOnce(int times) throws Exception {
        Ticket ticket = single();
        ValidationRequest request = request(ticket, trip(), "s-a");

        List<ValidationService.Outcome> outcomes = atOnce(times, () -> validations.validate(account, request));

        assertThat(outcomes).filteredOn(ValidationService.Outcome::created).hasSize(1);
        assertThat(outcomes).extracting(outcome -> outcome.attempt().id()).containsOnly(outcomes.get(0).attempt().id());
        assertThat(rows(request.validationRequestId())).isEqualTo(1);
        assertThat(events(ticket.id())).isEqualTo(1);
    }

    @Test
    void tenDifferentAttemptsAtOnceUseASingleTicketOnce() throws Exception {
        Ticket ticket = single();

        List<ValidationService.Outcome> outcomes = atOnce(10, () -> validate(ticket, trip()));

        assertThat(outcomes).filteredOn(outcome -> outcome.attempt().accepted()).hasSize(1);
        assertThat(outcomes).filteredOn(outcome -> !outcome.attempt().accepted())
                .allMatch(outcome -> outcome.attempt().reason() == Reason.TICKET_USED);
        assertThat(events(ticket.id())).isEqualTo(1);
    }

    @Test
    void aRequestIdentifierReusedForAnotherTripIsRefused() {
        Ticket ticket = pass();
        ValidationRequest request = request(ticket, trip(), "s-a");
        ValidationService.Outcome first = validations.validate(account, request);

        ValidationRequest other = new ValidationRequest(request.validationRequestId(), ticket.id(), "line-1",
                "outbound", trip(), "s-a");
        assertThatThrownBy(() -> validations.validate(account, other))
                .isInstanceOfSatisfying(ApiException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.VALIDATION_REQUEST_REUSED));
        assertThat(rows(request.validationRequestId())).isEqualTo(1);
        assertThat(validations.validate(account, request).attempt()).isEqualTo(first.attempt());
    }

    // --- US2: TicketValidated (FR-010) and 008's occupancy (SC-004) ---

    @Test
    void anAcceptedValidationIsAnnouncedWithTheFieldsOfTheContract() {
        Ticket ticket = pass();
        String trip = trip();
        ValidationService.Outcome outcome = validate(ticket, trip);

        String payload = jdbc.sql("""
                        SELECT payload::text FROM outbox_event
                        WHERE routing_key = 'ticket.validated.v1' AND payload -> 'data' ->> 'ticketId' = :id
                        """).param("id", ticket.id().toString()).query(String.class).single();
        JsonNode event = json.readTree(payload);
        assertThat(event.get("eventType").asString()).isEqualTo("TicketValidated");
        assertThat(event.get("version").asInt()).isEqualTo(1);
        assertThat(event.get("producer").asString()).isEqualTo("ticketing");
        assertThat(event.get("occurredAt").asString()).isEqualTo("2026-12-03T10:00:00Z");
        JsonNode data = event.get("data");
        assertThat(data.propertyNames()).containsExactlyInAnyOrder("validationId", "validationRequestId", "ticketId",
                "ticketType", "tripId", "serviceDate", "lineId", "directionId", "stopId", "validatedAt");
        assertThat(data.get("validationId").asString()).isEqualTo(outcome.attempt().id().toString());
        assertThat(data.get("ticketType").asString()).isEqualTo("PASS_24H");
        assertThat(data.get("tripId").asString()).isEqualTo(trip);
        assertThat(data.get("serviceDate").asString()).isEqualTo("2026-12-03");
        assertThat(data.get("lineId").asString()).isEqualTo("line-1");
        assertThat(data.get("directionId").asString()).isEqualTo("outbound");
        assertThat(data.get("stopId").asString()).isEqualTo("s-a");
        assertThat(data.get("validatedAt").asString()).isEqualTo("2026-12-03T10:00:00Z");
    }

    @Test
    void refusedAttemptsAreNotAnnounced() {
        Ticket ticket = single();
        validate(ticket, "unknown-3");
        coreDown = true;
        validate(ticket, trip());

        assertThat(events(ticket.id())).isZero();
    }

    @Test
    void occupancyCountsOneBoardingPerAcceptedValidation() {
        String trip = trip();
        Ticket first = pass();
        Ticket second = single();
        validate(first, trip);
        validate(first, trip);
        validate(second, trip);

        await().atMost(WAIT).untilAsserted(() -> assertThat(jdbc.sql(
                        "SELECT boardings FROM trip_occupancy WHERE trip_id = :trip AND service_date = :day")
                .param("trip", trip).param("day", TODAY).query(Integer.class).optional()).contains(2));
    }

    private static <T> List<T> atOnce(int times, Callable<T> task) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(times);
        try {
            CountDownLatch start = new CountDownLatch(1);
            List<Future<T>> futures = new ArrayList<>();
            for (int i = 0; i < times; i++) {
                futures.add(pool.submit(() -> {
                    start.await();
                    return task.call();
                }));
            }
            start.countDown();
            List<T> results = new ArrayList<>();
            for (Future<T> future : futures) {
                results.add(future.get());
            }
            return results;
        } finally {
            pool.shutdownNow();
        }
    }
}
