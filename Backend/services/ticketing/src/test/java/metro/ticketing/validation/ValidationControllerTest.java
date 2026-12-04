package metro.ticketing.validation;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import metro.ticketing.TestTokens;
import metro.ticketing.security.ApiException;
import metro.ticketing.security.ErrorCode;
import metro.ticketing.security.ErrorResponseWriter;
import metro.ticketing.security.SecurityConfig;
import metro.ticketing.tickets.TicketTypeCode;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** 007 T011: POST /api/v1/validations — access, body and answers (validation-api.yaml; FR-005, FR-009). */
@WebMvcTest(ValidationController.class)
@Import({SecurityConfig.class, ErrorResponseWriter.class})
class ValidationControllerTest {

    /** The subject of {@link TestTokens}. */
    private static final UUID ACCOUNT = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID REQUEST = UUID.fromString("7b1c8f7e-1111-4222-8333-444455556666");
    private static final UUID TICKET = UUID.fromString("3c5e7a9b-2d4f-4a6c-8e0b-1d3f5a7c9e2b");
    private static final Instant NOW = Instant.parse("2026-12-03T10:00:00Z");
    private static final String BODY = """
            {"validationRequestId":"%s","ticketId":"%s","lineId":"line-1","directionId":"outbound",
             "tripId":"t-1","stopId":"s-a"}""".formatted(REQUEST, TICKET);

    @DynamicPropertySource
    static void key(DynamicPropertyRegistry registry) {
        registry.add("metro.jwt.public-key", TestTokens::publicKeyPem);
    }

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private ValidationService validations;

    private static Attempt attempt(ValidationResult result, Reason reason) {
        return new Attempt(UUID.randomUUID(), ACCOUNT, REQUEST, TICKET, TicketTypeCode.SINGLE, "line-1", "outbound",
                "t-1", "s-a", LocalDate.of(2026, 12, 3), result, reason, NOW);
    }

    private ResultActions send(String token, String body) throws Exception {
        var request = post("/api/v1/validations").contentType(MediaType.APPLICATION_JSON).content(body);
        if (token != null) {
            request.header("Authorization", "Bearer " + token);
        }
        return mvc.perform(request);
    }

    @Test
    void aPassengerValidatesForTheAccountOfTheToken() throws Exception {
        Attempt accepted = attempt(ValidationResult.ACCEPTED, null);
        when(validations.validate(any(), any())).thenReturn(new ValidationService.Outcome(accepted, true, null));

        send(TestTokens.token("PASSENGER"), BODY)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(accepted.id().toString()))
                .andExpect(jsonPath("$.result").value("ACCEPTED"))
                .andExpect(jsonPath("$.reason").doesNotExist())
                .andExpect(jsonPath("$.serviceDate").value("2026-12-03"))
                .andExpect(jsonPath("$.decidedAt").value("2026-12-03T10:00:00Z"))
                .andExpect(jsonPath("$.accountId").doesNotExist());
        verify(validations).validate(eq(ACCOUNT),
                eq(new ValidationRequest(REQUEST, TICKET, "line-1", "outbound", "t-1", "s-a")));
    }

    @Test
    void aRefusalIsADecisionAndARepeatIsOk() throws Exception {
        when(validations.validate(any(), any())).thenReturn(
                new ValidationService.Outcome(attempt(ValidationResult.REFUSED, Reason.TICKET_USED), false, null));

        send(TestTokens.token("PASSENGER"), BODY)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result").value("REFUSED"))
                .andExpect(jsonPath("$.reason").value("TICKET_USED"));
    }

    @Test
    void aReusedRequestIsAConflict() throws Exception {
        when(validations.validate(any(), any())).thenThrow(new ApiException(ErrorCode.VALIDATION_REQUEST_REUSED));

        send(TestTokens.token("PASSENGER"), BODY)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("VALIDATION_REQUEST_REUSED"));
    }

    @Test
    void aVisitorIsAskedToSignIn() throws Exception {
        send(null, BODY).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
        verifyNoInteractions(validations);
    }

    @Test
    void staffDoNotValidate() throws Exception {
        send(TestTokens.token("STAFF"), BODY).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        verifyNoInteractions(validations);
    }

    @Test
    void aMalformedRequestIsNotADecision() throws Exception {
        send(TestTokens.token("PASSENGER"), BODY.replace("\"s-a\"", "\" \""))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("stopId"));
        send(TestTokens.token("PASSENGER"), BODY.replace(TICKET.toString(), "not-a-uuid"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(validations);
    }
}
