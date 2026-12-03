package metro.ticketing.tickets;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
import metro.ticketing.ContainersSupport;
import metro.ticketing.TestTokens;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

/** 006 T015: the passenger's own tickets and their state (FR-006, FR-009 to FR-011, FR-018). Rolled back. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class OwnTicketsTest {

    /** The subject of {@link TestTokens}. */
    private static final UUID ACCOUNT = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final Instant BOUGHT = Instant.parse("2026-12-02T10:00:00Z");
    private static final Instant SINGLE_EXPIRY = BOUGHT.plus(Duration.ofDays(30));

    @DynamicPropertySource
    static void containers(DynamicPropertyRegistry registry) {
        ContainersSupport.register(registry);
    }

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private PurchaseService purchases;

    @MockitoBean
    private Clock clock;

    @BeforeEach
    void startAtPurchase() {
        at(BOUGHT);
    }

    @Test
    void showsEveryFieldOfATicket() throws Exception {
        Ticket ticket = buy(ACCOUNT, "SINGLE", 150);

        list().andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value(ticket.id().toString()))
                .andExpect(jsonPath("$[0].ticketType").value("SINGLE"))
                .andExpect(jsonPath("$[0].name").value("Single ticket"))
                .andExpect(jsonPath("$[0].conditions").isNotEmpty())
                .andExpect(jsonPath("$[0].status").value("ACTIVE"))
                .andExpect(jsonPath("$[0].pricePaidCents").value(150))
                .andExpect(jsonPath("$[0].purchasedAt").value("2026-12-02T10:00:00Z"))
                .andExpect(jsonPath("$[0].expiresAt").value("2027-01-01T10:00:00Z"));
    }

    @Test
    void listsTheNewestFirst() throws Exception {
        Ticket oldest = buy(ACCOUNT, "SINGLE", 150);
        at(BOUGHT.plusSeconds(60));
        Ticket middle = buy(ACCOUNT, "PASS_24H", 450);
        at(BOUGHT.plusSeconds(120));
        Ticket newest = buy(ACCOUNT, "SINGLE", 150);

        list().andExpect(jsonPath("$[*].id", contains(newest.id().toString(), middle.id().toString(),
                oldest.id().toString())));
    }

    @Test
    void showsOnlyTheTicketsOfTheCaller() throws Exception {
        Ticket mine = buy(ACCOUNT, "SINGLE", 150);
        buy(UUID.randomUUID(), "SINGLE", 150);

        list().andExpect(jsonPath("$[*].id", contains(mine.id().toString())));
    }

    @Test
    void withoutTicketsTheListIsEmpty() throws Exception {
        buy(UUID.randomUUID(), "SINGLE", 150);

        list().andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void aSingleTicketIsActiveUntilJustBeforeThirtyDays() throws Exception {
        buy(ACCOUNT, "SINGLE", 150);
        at(SINGLE_EXPIRY.minusMillis(1));

        list().andExpect(jsonPath("$[0].status").value("ACTIVE"));
    }

    @Test
    void aSingleTicketIsExpiredAtThirtyDaysAndStaysListed() throws Exception {
        buy(ACCOUNT, "SINGLE", 150);

        at(SINGLE_EXPIRY);
        list().andExpect(jsonPath("$[0].status").value("EXPIRED"));
        at(SINGLE_EXPIRY.plus(Duration.ofDays(365)));
        list().andExpect(jsonPath("$", hasSize(1))).andExpect(jsonPath("$[0].status").value("EXPIRED"));
    }

    @Test
    void aPassNeverValidatedIsActiveAfterAYearWithoutExpiry() throws Exception {
        buy(ACCOUNT, "PASS_24H", 450);
        at(BOUGHT.plus(Duration.ofDays(365)));

        list().andExpect(jsonPath("$[0].status").value("ACTIVE"))
                .andExpect(jsonPath("$[0].expiresAt").value(nullValue()));
    }

    @Test
    void aPassIsExpiredOnceItsExpiryHasPassed() throws Exception {
        Ticket pass = buy(ACCOUNT, "PASS_24H", 450);
        Instant end = BOUGHT.plus(Duration.ofHours(30));
        // What 007 writes at the first validation.
        jdbc.sql("UPDATE ticket SET expires_at = :end WHERE id = :id")
                .param("end", OffsetDateTime.ofInstant(end, ZoneOffset.UTC)).param("id", pass.id()).update();

        at(end.minusMillis(1));
        list().andExpect(jsonPath("$[0].status").value("ACTIVE"));
        at(end);
        list().andExpect(jsonPath("$[0].status").value("EXPIRED"));
    }

    @Test
    void aUsedTicketStaysUsedAfterItsExpiry() throws Exception {
        Ticket ticket = buy(ACCOUNT, "SINGLE", 150);
        jdbc.sql("UPDATE ticket SET status = 'USED' WHERE id = :id").param("id", ticket.id()).update();

        list().andExpect(jsonPath("$[0].status").value("USED"));
        at(SINGLE_EXPIRY.plusSeconds(1));
        list().andExpect(jsonPath("$[0].status").value("USED"));
    }

    @Test
    void aVisitorIsNotSignedIn() throws Exception {
        mvc.perform(get("/api/v1/tickets")).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @Test
    void staffHaveNoTicketsOfTheirOwn() throws Exception {
        mvc.perform(get("/api/v1/tickets").header("Authorization", "Bearer " + TestTokens.token("STAFF")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    private void at(Instant now) {
        when(clock.instant()).thenReturn(now);
    }

    private Ticket buy(UUID account, String type, int priceCents) {
        return purchases.buy(account, new PurchaseRequest(UUID.randomUUID(), type, priceCents)).ticket();
    }

    private ResultActions list() throws Exception {
        return mvc.perform(get("/api/v1/tickets").header("Authorization", "Bearer " + TestTokens.token("PASSENGER")))
                .andExpect(status().isOk());
    }
}
