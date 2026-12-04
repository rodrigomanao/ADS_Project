package metro.ticketing.validation;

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

/** 007 T015: validation activity and ticket usage for staff (FR-009, FR-011, FR-012; SC-006). Rolled back. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class StaffValidationTest {

    private static final Instant NOW = Instant.parse("2030-01-10T10:00:00Z");
    private static final LocalDate DAY = LocalDate.of(2030, 1, 10);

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

    private Ticket ticket;

    @BeforeEach
    void prepare() {
        when(clock.instant()).thenReturn(NOW);
        ticket = new Ticket(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), TicketTypeCode.SINGLE,
                "Single ticket", "conditions", 150, false, NOW.minus(Duration.ofHours(1)),
                NOW.plus(Duration.ofDays(29)));
        tickets.add(ticket);
        record("line-1", "t-1", ValidationResult.ACCEPTED, null, NOW.minusSeconds(30));
        record("line-1", "t-1", ValidationResult.REFUSED, Reason.TICKET_USED, NOW.minusSeconds(20));
        record("line-2", "t-9", ValidationResult.REFUSED, Reason.TRIP_NOT_SCHEDULED, NOW.minusSeconds(10));
    }

    private void record(String line, String trip, ValidationResult result, Reason reason, Instant at) {
        attempts.add(new Attempt(UUID.randomUUID(), ticket.accountId(), UUID.randomUUID(), ticket.id(),
                TicketTypeCode.SINGLE, line, "outbound", trip, "s-a", DAY, result, reason, at));
    }

    private ResultActions read(String path, String profile) throws Exception {
        var request = get(path);
        if (profile != null) {
            request.header("Authorization", "Bearer " + TestTokens.token(profile));
        }
        return mvc.perform(request);
    }

    @Test
    void staffSeeTheAttemptsOfADayNewestFirstWithTotals() throws Exception {
        read("/api/v1/staff/validations?serviceDate=2030-01-10", "STAFF")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.serviceDate").value("2030-01-10"))
                .andExpect(jsonPath("$.accepted").value(1))
                .andExpect(jsonPath("$.refused").value(2))
                .andExpect(jsonPath("$.truncated").value(false))
                .andExpect(jsonPath("$.attempts", hasSize(3)))
                .andExpect(jsonPath("$.attempts[*].reason", contains("TRIP_NOT_SCHEDULED", "TICKET_USED", null)))
                .andExpect(jsonPath("$.attempts[0].accountId").doesNotExist());
    }

    @Test
    void staffFilterByLineTripAndResult() throws Exception {
        read("/api/v1/staff/validations?serviceDate=2030-01-10&lineId=line-1", "STAFF")
                .andExpect(jsonPath("$.attempts", hasSize(2)))
                .andExpect(jsonPath("$.accepted").value(1)).andExpect(jsonPath("$.refused").value(1));
        read("/api/v1/staff/validations?serviceDate=2030-01-10&tripId=t-9", "STAFF")
                .andExpect(jsonPath("$.attempts", hasSize(1)));
        read("/api/v1/staff/validations?serviceDate=2030-01-10&result=ACCEPTED", "STAFF")
                .andExpect(jsonPath("$.attempts", hasSize(1)))
                .andExpect(jsonPath("$.accepted").value(1)).andExpect(jsonPath("$.refused").value(0));
        read("/api/v1/staff/validations?serviceDate=2030-01-11", "STAFF")
                .andExpect(jsonPath("$.attempts", hasSize(0)));
    }

    @Test
    void staffLookUpOneTicketAndItsAttempts() throws Exception {
        read("/api/v1/staff/tickets/" + ticket.id(), "STAFF")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ticketId").value(ticket.id().toString()))
                .andExpect(jsonPath("$.ticketType").value("SINGLE"))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.attempts", hasSize(3)))
                .andExpect(jsonPath("$.attempts[0].result").value("ACCEPTED"))
                .andExpect(jsonPath("$.accountId").doesNotExist());
        read("/api/v1/staff/tickets/" + UUID.randomUUID(), "STAFF")
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("TICKET_NOT_FOUND"));
        read("/api/v1/staff/tickets/not-a-uuid", "STAFF")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PARAMETER"));
    }

    @Test
    void onlyStaffConsultValidationActivity() throws Exception {
        read("/api/v1/staff/validations?serviceDate=2030-01-10", null).andExpect(status().isUnauthorized());
        read("/api/v1/staff/validations?serviceDate=2030-01-10", "PASSENGER").andExpect(status().isForbidden());
        read("/api/v1/staff/tickets/" + ticket.id(), "PASSENGER").andExpect(status().isForbidden());
        read("/api/v1/staff/validations", "STAFF")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PARAMETER"));
        read("/api/v1/staff/validations?serviceDate=2030-01-10&result=MAYBE", "STAFF")
                .andExpect(status().isBadRequest());
    }
}
