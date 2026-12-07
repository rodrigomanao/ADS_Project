package metro.ticketing.tickets;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import metro.ticketing.TestTokens;
import metro.ticketing.security.ApiException;
import metro.ticketing.security.ErrorCode;
import metro.ticketing.security.ErrorResponseWriter;
import metro.ticketing.security.SecurityConfig;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** 006 T010: POST /api/v1/tickets (tickets-api.yaml; FR-003, FR-006 to FR-008; SC-002). */
@WebMvcTest(TicketController.class)
@Import({SecurityConfig.class, ErrorResponseWriter.class})
class PurchaseControllerTest {

    /** The subject of {@link TestTokens}. */
    private static final UUID ACCOUNT = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID REQUEST = UUID.fromString("7b1c8f7e-1111-4222-8333-444455556666");
    private static final Instant NOW = Instant.parse("2026-12-02T10:00:00Z");
    private static final String BODY = body("\"" + REQUEST + "\"", "\"SINGLE\"", "150");

    @DynamicPropertySource
    static void key(DynamicPropertyRegistry registry) {
        registry.add("metro.jwt.public-key", TestTokens::publicKeyPem);
    }

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private PurchaseService purchases;

    @MockitoBean
    private TicketRepository tickets;

    @MockitoBean
    private Clock clock;

    @BeforeEach
    void now() {
        when(clock.instant()).thenReturn(NOW);
    }

    @Test
    void aPassengerBuysATicketForTheAccountOfTheToken() throws Exception {
        Ticket ticket = ticket(TicketTypeCode.SINGLE, NOW.plus(Duration.ofDays(30)));
        when(purchases.buy(any(), any())).thenReturn(new PurchaseService.Result(ticket, true));

        send(TestTokens.token("PASSENGER"), BODY)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(ticket.id().toString()))
                .andExpect(jsonPath("$.ticketType").value("SINGLE"))
                .andExpect(jsonPath("$.name").value("Single ticket"))
                .andExpect(jsonPath("$.conditions").value("One journey."))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.pricePaidCents").value(150))
                .andExpect(jsonPath("$.purchasedAt").value("2026-12-02T10:00:00Z"))
                .andExpect(jsonPath("$.expiresAt").value("2027-01-01T10:00:00Z"))
                .andExpect(jsonPath("$.accountId").doesNotExist());
        verify(purchases).buy(eq(ACCOUNT), eq(new PurchaseRequest(REQUEST, "SINGLE", 150)));
    }

    @Test
    void aRepeatedRequestAnswers200WithTheCurrentState() throws Exception {
        when(purchases.buy(any(), any())).thenReturn(
                new PurchaseService.Result(ticket(TicketTypeCode.SINGLE, NOW), false));

        send(TestTokens.token("PASSENGER"), BODY)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("EXPIRED"));
    }

    @Test
    void aPassWithoutExpiryAnswersNull() throws Exception {
        when(purchases.buy(any(), any())).thenReturn(
                new PurchaseService.Result(ticket(TicketTypeCode.PASS_24H, null), true));

        send(TestTokens.token("PASSENGER"), BODY)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.expiresAt").value(nullValue()));
    }

    @Test
    void aVisitorIsNotSignedIn() throws Exception {
        mvc.perform(post("/api/v1/tickets").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
        verifyNoInteractions(purchases);
    }

    @Test
    void anExpiredOrForeignTokenIsNotSignedIn() throws Exception {
        for (String token : new String[] {TestTokens.expiredToken("PASSENGER"),
            TestTokens.tokenSignedWithAnotherKey("PASSENGER")}) {
            send(token, BODY).andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
        }
        verifyNoInteractions(purchases);
    }

    @Test
    void staffMayNotBuy() throws Exception {
        send(TestTokens.token("STAFF"), BODY)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        verifyNoInteractions(purchases);
    }

    @ParameterizedTest
    @CsvSource(nullValues = "-", value = {
        "purchaseRequestId, null, '\"SINGLE\"', 150",
        "purchaseRequestId, '\"not-a-uuid\"', '\"SINGLE\"', 150",
        "ticketType, -, null, 150",
        "ticketType, -, '\" \"', 150",
        "ticketType, -, '\"SINGLE_SINGLE_SINGLE_\"', 150",
        "priceCents, -, '\"SINGLE\"', null",
        "priceCents, -, '\"SINGLE\"', 0",
        "priceCents, -, '\"SINGLE\"', -5",
        "priceCents, -, '\"SINGLE\"', 150.9",
        "priceCents, -, '\"SINGLE\"', '\"many\"'"
    })
    void aMissingOrMalformedFieldIsRefusedByName(String field, String request, String type, String price)
            throws Exception {
        send(TestTokens.token("PASSENGER"), body(request == null ? "\"" + REQUEST + "\"" : request, type, price))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors", hasSize(1)))
                .andExpect(jsonPath("$.fieldErrors[0].field").value(field));
        verifyNoInteractions(purchases);
    }

    @Test
    void anEmptyBodyNamesEveryField() throws Exception {
        send(TestTokens.token("PASSENGER"), "{}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors", hasSize(3)));
    }

    @ParameterizedTest
    @EnumSource(value = ErrorCode.class, names = {"TICKET_TYPE_NOT_FOUND", "TICKET_TYPE_NOT_ON_SALE",
        "PRICE_CHANGED", "PURCHASE_REQUEST_REUSED"})
    void aRefusedPurchaseAnswersItsCode(ErrorCode code) throws Exception {
        when(purchases.buy(any(), any())).thenThrow(new ApiException(code));

        send(TestTokens.token("PASSENGER"), BODY)
                .andExpect(status().is(code.status().value()))
                .andExpect(jsonPath("$.code").value(code.name()))
                .andExpect(jsonPath("$.correlationId").isNotEmpty());
    }

    private ResultActions send(String token, String body) throws Exception {
        return mvc.perform(post("/api/v1/tickets").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private static String body(String request, String type, String price) {
        return "{\"purchaseRequestId\":" + request + ",\"ticketType\":" + type + ",\"priceCents\":" + price + "}";
    }

    private static Ticket ticket(TicketTypeCode type, Instant expiresAt) {
        return new Ticket(UUID.randomUUID(), ACCOUNT, REQUEST, type, "Single ticket", "One journey.", 150, false, NOW,
                expiresAt);
    }
}
