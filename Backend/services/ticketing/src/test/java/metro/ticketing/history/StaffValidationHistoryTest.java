package metro.ticketing.history;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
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

/** 011 T010: validation history of a period and the ticket answer for staff (US1, FR-001 to FR-005). Rolled back. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class StaffValidationHistoryTest {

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

    private Ticket ticket;

    @BeforeEach
    void prepare() {
        when(clock.instant()).thenReturn(NOW);
        ticket = new Ticket(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), TicketTypeCode.SINGLE,
                "Single ticket", "conditions", 150, false, NOW.minus(Duration.ofDays(2)),
                NOW.plus(Duration.ofDays(28)));
        tickets.add(ticket);
        record(DAY.minusDays(1), "line-1", ValidationResult.ACCEPTED, null, NOW.minus(Duration.ofDays(1)));
        record(DAY, "line-1", ValidationResult.REFUSED, Reason.TICKET_USED, NOW.minusSeconds(20));
        record(DAY, "line-2", ValidationResult.REFUSED, Reason.TRIP_NOT_SCHEDULED, NOW.minusSeconds(10));
        tickets.markUsed(ticket.id(), NOW.minus(Duration.ofDays(1)));
    }

    private void record(LocalDate day, String line, ValidationResult result, Reason reason, Instant at) {
        attempts.add(new Attempt(UUID.randomUUID(), ticket.accountId(), UUID.randomUUID(), ticket.id(),
                TicketTypeCode.SINGLE, line, "outbound", "t-" + line, "s-a", day, result, reason, at));
    }

    private ResultActions read(String path, String profile) throws Exception {
        var request = get(path);
        if (profile != null) {
            request.header("Authorization", "Bearer " + TestTokens.token(profile));
        }
        return mvc.perform(request);
    }

    @Test
    void staffSeeEveryAttemptOfAPeriodNewestFirstWithTotals() throws Exception {
        read("/api/v1/staff/history/validations?from=2031-03-09&to=2031-03-10", "STAFF")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.from").value("2031-03-09"))
                .andExpect(jsonPath("$.accepted").value(1))
                .andExpect(jsonPath("$.refused").value(2))
                .andExpect(jsonPath("$.records", hasSize(3)))
                .andExpect(jsonPath("$.records[*].reason", contains("TRIP_NOT_SCHEDULED", "TICKET_USED", null)))
                .andExpect(jsonPath("$.records[0].accountId").doesNotExist())
                .andExpect(jsonPath("$.before").value(nullValue()));
        read("/api/v1/staff/history/validations?from=2031-03-10&to=2031-03-10", "STAFF")
                .andExpect(jsonPath("$.records", hasSize(2)))
                .andExpect(jsonPath("$.accepted").value(0));
    }

    @Test
    void staffFilterByResultLineAndTicket() throws Exception {
        String period = "/api/v1/staff/history/validations?from=2031-03-09&to=2031-03-10";
        read(period + "&result=REFUSED", "STAFF")
                .andExpect(jsonPath("$.records", hasSize(2))).andExpect(jsonPath("$.accepted").value(0));
        read(period + "&lineId=line-2", "STAFF").andExpect(jsonPath("$.records", hasSize(1)));
        read(period + "&ticketId=" + ticket.id(), "STAFF").andExpect(jsonPath("$.records", hasSize(3)));
        read(period + "&ticketId=" + UUID.randomUUID(), "STAFF").andExpect(jsonPath("$.records", hasSize(0)));
    }

    @Test
    void pagesFollowTheCursorWithoutRepeatingOrLosingRecords() throws Exception {
        for (int i = 0; i < StaffHistoryController.PAGE; i++) {
            record(DAY, "line-3", ValidationResult.REFUSED, Reason.TICKET_USED, NOW.minusSeconds(100 + i));
        }
        String period = "/api/v1/staff/history/validations?from=2031-03-09&to=2031-03-10";
        String first = read(period, "STAFF")
                .andExpect(jsonPath("$.records", hasSize(StaffHistoryController.PAGE)))
                .andReturn().getResponse().getContentAsString();
        String before = JsonPath.read(first, "$.before");
        read(period + "&before=" + before, "STAFF")
                .andExpect(jsonPath("$.records", hasSize(3)))
                .andExpect(jsonPath("$.records[2].result").value("ACCEPTED"))
                .andExpect(jsonPath("$.before").value(nullValue()))
                .andExpect(jsonPath("$.refused").value(StaffHistoryController.PAGE + 2));
    }

    @Test
    void aBadPeriodOrCursorIsRefused() throws Exception {
        read("/api/v1/staff/history/validations", "STAFF")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PARAMETER"));
        read("/api/v1/staff/history/validations?from=2031-03-10&to=2031-03-09", "STAFF")
                .andExpect(status().isBadRequest());
        read("/api/v1/staff/history/validations?from=2031-01-01&to=2031-02-01", "STAFF")
                .andExpect(status().isBadRequest());
        read("/api/v1/staff/history/validations?from=2031-03-10&to=2031-03-10&before=nope", "STAFF")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PARAMETER"));
        read("/api/v1/staff/history/validations?from=2031-03-10&to=2031-03-10&ticketId=x", "STAFF")
                .andExpect(status().isBadRequest());
    }

    @Test
    void onlyStaffConsultTheHistory() throws Exception {
        String path = "/api/v1/staff/history/validations?from=2031-03-10&to=2031-03-10";
        read(path, null).andExpect(status().isUnauthorized());
        read(path, "PASSENGER").andExpect(status().isForbidden());
    }

    @Test
    void theTicketAnswerShowsPriceAndEveryStateChange() throws Exception {
        read("/api/v1/staff/tickets/" + ticket.id(), "STAFF")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Single ticket"))
                .andExpect(jsonPath("$.pricePaidCents").value(150))
                .andExpect(jsonPath("$.status").value("USED"))
                .andExpect(jsonPath("$.stateChanges[*].status", contains("ACTIVE", "USED")))
                .andExpect(jsonPath("$.stateChanges[0].derived").value(false))
                .andExpect(jsonPath("$.attempts", hasSize(3)));
    }
}
