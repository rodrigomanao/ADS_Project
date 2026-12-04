package metro.notification.security;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import java.sql.SQLException;
import metro.notification.TestTokens;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.CannotGetJdbcConnectionException;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 009 T006: the error bodies of notification-api.yaml (005 contracts/access-token.md). */
@WebMvcTest(ApiErrorHandlerTest.FailingController.class)
@Import({ApiErrorHandlerTest.FailingController.class, SecurityConfig.class, ErrorResponseWriter.class})
class ApiErrorHandlerTest {

    @DynamicPropertySource
    static void key(DynamicPropertyRegistry registry) {
        registry.add("metro.jwt.public-key", TestTokens::publicKeyPem);
    }

    @Autowired
    private MockMvc mvc;

    @ParameterizedTest
    @CsvSource({
        "TARGET_NOT_FOUND, 404", "NETWORK_UNAVAILABLE, 503", "VALIDATION_FAILED, 400", "SERVICE_UNAVAILABLE, 503"
    })
    void businessErrorHasItsStatusCodeMessageAndCorrelationId(String code, int status) throws Exception {
        mvc.perform(get("/test/fail/" + code).header("Authorization", token())
                        .header(CorrelationIdFilter.HEADER, "abc-123"))
                .andExpect(status().is(status))
                .andExpect(jsonPath("$.code").value(code))
                .andExpect(jsonPath("$.message").isNotEmpty())
                .andExpect(jsonPath("$.correlationId").value("abc-123"))
                .andExpect(content().string(not(containsString("fieldErrors"))));
    }

    @Test
    void invalidBodyHasOneEntryPerField() throws Exception {
        send("{\"name\":\" \",\"price\":0}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.correlationId").isNotEmpty())
                .andExpect(jsonPath("$.fieldErrors", hasSize(2)))
                .andExpect(jsonPath("$.fieldErrors[?(@.field == 'name')].message").isNotEmpty())
                .andExpect(jsonPath("$.fieldErrors[?(@.field == 'price')].message").isNotEmpty());
    }

    @Test
    void malformedJsonIsAValidationError() throws Exception {
        send("{not json")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void valueOfTheWrongTypeIsAValidationErrorOfItsField() throws Exception {
        send("{\"name\":\"ok\",\"price\":\"many\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors", hasSize(1)))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("price"))
                .andExpect(content().string(not(containsString("many"))));
    }

    @Test
    void missingAndMistypedParametersAreValidationErrorsOfTheirField() throws Exception {
        mvc.perform(get("/test/parameter").header("Authorization", token()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("value"));
        mvc.perform(get("/test/parameter").param("value", "secretish").header("Authorization", token()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("value"))
                .andExpect(content().string(not(containsString("secretish"))));
    }

    @Test
    void valueRefusedByAnOperationNamesItsField() throws Exception {
        mvc.perform(get("/test/refused").header("Authorization", token()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors", hasSize(1)))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("kind"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"no-connection", "no-transaction", "transient"})
    void unavailableDatabaseIsServiceUnavailable(String failure) throws Exception {
        mvc.perform(get("/test/database/" + failure).header("Authorization", token()))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("SERVICE_UNAVAILABLE"))
                .andExpect(content().string(not(containsString("jdbc:"))));
    }

    @Test
    void unexpectedErrorHidesItsCause() throws Exception {
        mvc.perform(get("/test/database/other").header("Authorization", token()))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.code").value("INTERNAL_ERROR"))
                .andExpect(content().string(not(containsString("jdbc:"))));
    }

    @Test
    void unknownPathKeepsItsStatus() throws Exception {
        mvc.perform(get("/test/nothing").header("Authorization", token()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.correlationId").isNotEmpty());
    }

    @Test
    void unauthenticatedAnswerHasNoFieldErrors() throws Exception {
        mvc.perform(get("/test/parameter"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"))
                .andExpect(content().string(not(containsString("fieldErrors"))));
    }

    private ResultActions send(String body) throws Exception {
        return mvc.perform(post("/test/validate").header("Authorization", token())
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private static String token() {
        return "Bearer " + TestTokens.token("PASSENGER");
    }

    /** Test-only operations that fail on purpose. */
    @RestController
    static class FailingController {

        record Body(@NotBlank String name, @Min(1) int price) {
        }

        @GetMapping("/test/fail/{code}")
        String fail(@PathVariable String code) {
            throw new ApiException(ErrorCode.valueOf(code));
        }

        @PostMapping("/test/validate")
        String validate(@Valid @RequestBody Body body) {
            return body.name();
        }

        @GetMapping("/test/parameter")
        String parameter(@RequestParam long value) {
            return String.valueOf(value);
        }

        @GetMapping("/test/refused")
        String refused() {
            throw ApiException.invalid("kind", "has an invalid value");
        }

        @GetMapping("/test/database/{failure}")
        String database(@PathVariable String failure) {
            throw switch (failure) {
                case "no-connection" -> new CannotGetJdbcConnectionException("jdbc: url");
                case "no-transaction" -> new CannotCreateTransactionException("jdbc: url", new SQLException("down"));
                case "transient" -> new CannotAcquireLockException("jdbc: lock");
                default -> new IllegalStateException("jdbc: other");
            };
        }
    }
}
