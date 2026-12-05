package metro.ticketing.history;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import metro.ticketing.ContainersSupport;
import metro.ticketing.TestTokens;
import metro.ticketing.tickets.Ticket;
import metro.ticketing.tickets.TicketRepository;
import metro.ticketing.tickets.TicketTypeCode;
import metro.ticketing.validation.Attempt;
import metro.ticketing.validation.Reason;
import metro.ticketing.validation.ValidationRepository;
import metro.ticketing.validation.ValidationResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

/** 011 T013: the passenger's tickets and validations in "my history" (US2, FR-010, FR-011, FR-014). Rolled back. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class OwnHistoryTest {

    /** The subject of {@link TestTokens}. */
    private static final UUID ME = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID SOMEONE_ELSE = UUID.randomUUID();
    private static final Instant NOW = Instant.parse("2031-03-10T10:00:00Z");
    private static final LocalDate DAY = LocalDate.of(2031, 3, 10);

    @DynamicPropertySource
    static void containers(DynamicPropertyRegistry registry) {
        ContainersSupport.register(registry);
    }

    @Autowired
    private MockMvc mvc;

    @Autowired
    private TicketRepository tickets;

    @Autowired
    private ValidationRepository attempts;

    @MockitoBean
    private Clock clock;

    @BeforeEach
    void at() {
        when(clock.instant()).thenReturn(NOW);
    }

    private Ticket ticket(UUID account, Instant bought, Instant expires) {
        Ticket ticket = new Ticket(UUID.randomUUID(), account, UUID.randomUUID(), TicketTypeCode.SINGLE,
                "Single ticket", "conditions", 150, false, bought, expires);
        tickets.add(ticket);
        return ticket;
    }

    private void attempt(Ticket ticket, ValidationResult result, Reason reason, Instant at) {
        attempts.add(new Attempt(UUID.randomUUID(), ticket.accountId(), UUID.randomUUID(), ticket.id(),
                TicketTypeCode.SINGLE, "line-1", "outbound", "t-1", "s-a", DAY, result, reason, at));
    }

    private ResultActions read(String path, String profile) throws Exception {
        var request = get(path);
        if (profile != null) {
            request.header("Authorization", "Bearer " + TestTokens.token(profile));
        }
        return mvc.perform(request);
    }

    @Test
    void aPassengerSeesTheirTicketsWithEveryStateChange() throws Exception {
        Ticket used = ticket(ME, NOW.minus(Duration.ofDays(3)), NOW.plus(Duration.ofDays(27)));
        tickets.markUsed(used.id(), NOW.minus(Duration.ofDays(2)));
        Ticket expired = ticket(ME, NOW.minus(Duration.ofDays(40)), NOW.minus(Duration.ofDays(10)));
        ticket(SOMEONE_ELSE, NOW.minus(Duration.ofDays(1)), NOW.plus(Duration.ofDays(29)));

        read("/api/v1/history/tickets", "PASSENGER")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].id").value(used.id().toString()))
                .andExpect(jsonPath("$[0].status").value("USED"))
                .andExpect(jsonPath("$[0].pricePaidCents").value(150))
                .andExpect(jsonPath("$[0].stateChanges[*].status", contains("ACTIVE", "USED")))
                .andExpect(jsonPath("$[1].id").value(expired.id().toString()))
                .andExpect(jsonPath("$[1].status").value("EXPIRED"))
                .andExpect(jsonPath("$[1].stateChanges[*].status", contains("ACTIVE", "EXPIRED")))
                .andExpect(jsonPath("$[1].stateChanges[1].derived").value(true))
                .andExpect(jsonPath("$[1].stateChanges[1].at").value(
                        NOW.minus(Duration.ofDays(10)).toString()));
    }

    @Test
    void aPassengerSeesTheirAcceptedAndRefusedAttemptsOnly() throws Exception {
        Ticket mine = ticket(ME, NOW.minus(Duration.ofDays(1)), NOW.plus(Duration.ofDays(29)));
        Ticket theirs = ticket(SOMEONE_ELSE, NOW.minus(Duration.ofDays(1)), NOW.plus(Duration.ofDays(29)));
        attempt(mine, ValidationResult.ACCEPTED, null, NOW.minusSeconds(60));
        attempt(mine, ValidationResult.REFUSED, Reason.ALREADY_VALIDATED_ON_TRIP, NOW.minusSeconds(30));
        attempt(theirs, ValidationResult.ACCEPTED, null, NOW.minusSeconds(10));

        read("/api/v1/history/validations", "PASSENGER")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.records", hasSize(2)))
                .andExpect(jsonPath("$.records[*].result", contains("REFUSED", "ACCEPTED")))
                .andExpect(jsonPath("$.records[0].reason").value("ALREADY_VALIDATED_ON_TRIP"))
                .andExpect(jsonPath("$.records[*].ticketId",
                        contains(mine.id().toString(), mine.id().toString())));
    }

    @Test
    void aPassengerWithNothingGetsEmptyLists() throws Exception {
        read("/api/v1/history/tickets", "PASSENGER").andExpect(jsonPath("$", hasSize(0)));
        read("/api/v1/history/validations", "PASSENGER").andExpect(jsonPath("$.records", hasSize(0)));
    }

    @Test
    void onlyPassengersHaveAHistory() throws Exception {
        read("/api/v1/history/tickets", null).andExpect(status().isUnauthorized());
        read("/api/v1/history/tickets", "STAFF").andExpect(status().isForbidden());
        read("/api/v1/history/validations", "STAFF").andExpect(status().isForbidden());
        read("/api/v1/history/validations?before=bad", "PASSENGER").andExpect(status().isBadRequest());
    }
}
