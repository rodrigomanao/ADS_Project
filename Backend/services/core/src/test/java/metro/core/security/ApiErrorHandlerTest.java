package metro.core.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** T008: structured error body, correlation id, and no internal details (FR-007, FR-012). */
@WebMvcTest(controllers = ApiErrorHandlerTest.FailingController.class)
@Import(ApiErrorHandlerTest.FailingController.class)
@TestSecurityConfig
class ApiErrorHandlerTest {

    private static final String TOKEN = "Bearer " + TestKeys.token("PASSENGER");

    @Autowired
    private MockMvc mockMvc;

    @Test
    void businessErrorUsesItsCodeStatusAndTheCorrelationIdReceived() throws Exception {
        mockMvc.perform(get("/test/conflict").header("Authorization", TOKEN)
                        .header(CorrelationIdFilter.HEADER, "abc-123"))
                .andExpect(status().isConflict())
                .andExpect(header().string(CorrelationIdFilter.HEADER, "abc-123"))
                .andExpect(jsonPath("$.code").value("EMAIL_ALREADY_REGISTERED"))
                .andExpect(jsonPath("$.message").value("This email is already registered."))
                .andExpect(jsonPath("$.correlationId").value("abc-123"))
                .andExpect(jsonPath("$.fieldErrors").doesNotExist());
    }

    @Test
    void malformedCorrelationIdIsReplacedByAGeneratedOne() throws Exception {
        mockMvc.perform(get("/test/conflict").header("Authorization", TOKEN)
                        .header(CorrelationIdFilter.HEADER, "<script>"))
                .andExpect(jsonPath("$.correlationId").value(not(containsString("<"))))
                .andExpect(jsonPath("$.correlationId").isNotEmpty());
    }

    @Test
    void invalidFieldsAreListedOneByOne() throws Exception {
        mockMvc.perform(post("/test/validate").header("Authorization", TOKEN)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("name"))
                .andExpect(jsonPath("$.fieldErrors[0].message").isNotEmpty());
    }

    @Test
    void unreadableBodyIsAValidationError() throws Exception {
        mockMvc.perform(post("/test/validate").header("Authorization", TOKEN)
                        .contentType(MediaType.APPLICATION_JSON).content("{not json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    /** 004 T005: what a service finds wrong is answered like an invalid field of the body. */
    @Test
    void fieldsRefusedByAServiceAreListedOneByOne() throws Exception {
        mockMvc.perform(get("/test/refused-fields").header("Authorization", TOKEN)
                        .header(CorrelationIdFilter.HEADER, "abc-123"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.correlationId").value("abc-123"))
                .andExpect(jsonPath("$.fieldErrors.length()").value(2))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("lineId"))
                .andExpect(jsonPath("$.fieldErrors[0].message").value("This line does not exist."))
                .andExpect(jsonPath("$.fieldErrors[1].field").value("tripId"));
    }

    /** 004 T005: the field is named and the value received never is. */
    @ParameterizedTest
    @ValueSource(strings = {
        "{\"name\":\"a\",\"minutes\":\"secret-value\"}", "{\"name\":\"a\",\"minutes\":5.5}",
        "{\"name\":\"a\",\"minutes\":99999999999}"
    })
    void valueOfTheWrongTypeNamesItsField(String body) throws Exception {
        mockMvc.perform(post("/test/validate").header("Authorization", TOKEN)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors.length()").value(1))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("minutes"))
                .andExpect(content().string(not(containsString("secret-value"))));
    }

    /** 004 T005: a wrong item of a list names the list, not its position. */
    @Test
    void wrongItemOfAListNamesTheList() throws Exception {
        mockMvc.perform(post("/test/validate").header("Authorization", TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"a\",\"numbers\":[1,\"secret-value\"]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("numbers"))
                .andExpect(content().string(not(containsString("secret-value"))));
    }

    /** 004 T005: a query parameter or path variable of the wrong type. */
    @Test
    void wrongParameterNamesItself() throws Exception {
        mockMvc.perform(get("/test/parameter?serviceDate=secret-value").header("Authorization", TOKEN))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("serviceDate"))
                .andExpect(content().string(not(containsString("secret-value"))));
    }

    /** 004 T005: the endpoints of 002 and 003 already answer this, so it stays as it was. */
    @Test
    void missingParameterKeepsItsAnswer() throws Exception {
        mockMvc.perform(get("/test/parameter").header("Authorization", TOKEN))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"))
                .andExpect(jsonPath("$.fieldErrors").doesNotExist());
    }

    @ParameterizedTest
    @CsvSource({"DISRUPTION_NOT_FOUND, 404", "DISRUPTION_REQUEST_REUSED, 409", "DISRUPTION_ENDED, 409"})
    void disruptionErrorsHaveTheirStatus(String code, int status) throws Exception {
        mockMvc.perform(get("/test/code/" + code).header("Authorization", TOKEN)
                        .header(CorrelationIdFilter.HEADER, "abc-123"))
                .andExpect(status().is(status))
                .andExpect(jsonPath("$.code").value(code))
                .andExpect(jsonPath("$.message").isNotEmpty())
                .andExpect(jsonPath("$.correlationId").value("abc-123"))
                .andExpect(jsonPath("$.fieldErrors").doesNotExist());
    }

    @Test
    void unexpectedErrorHidesTheExceptionAndStackTrace() throws Exception {
        mockMvc.perform(get("/test/crash").header("Authorization", TOKEN))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.code").value("INTERNAL_ERROR"))
                .andExpect(jsonPath("$.trace").doesNotExist())
                .andExpect(content().string(not(containsString("secret-password"))))
                .andExpect(content().string(not(containsString("IllegalStateException"))));
    }

    /** T029: the log keeps the exception types and stack frames, but no message that could hold a secret. */
    @Test
    @ExtendWith(OutputCaptureExtension.class)
    void unexpectedErrorIsLoggedWithoutExceptionMessages(CapturedOutput output) throws Exception {
        mockMvc.perform(get("/test/crash").header("Authorization", TOKEN)
                        .header(CorrelationIdFilter.HEADER, "log-check-1"))
                .andExpect(status().isInternalServerError());

        assertThat(output.getAll())
                .contains("Unexpected error", "log-check-1")
                .contains("java.lang.IllegalStateException")
                .contains("Caused by: java.lang.RuntimeException")
                .contains("FailingController.crash")
                .doesNotContain("secret-password");
    }

    /** Test-only endpoints that fail on purpose. */
    @RestController
    static class FailingController {

        record Body(@NotBlank String name, Integer minutes, List<Integer> numbers) {
        }

        @GetMapping("/test/conflict")
        String conflict() {
            throw new ApiException(ErrorCode.EMAIL_ALREADY_REGISTERED);
        }

        @PostMapping("/test/validate")
        String validate(@Valid @RequestBody Body body) {
            return body.name();
        }

        @GetMapping("/test/refused-fields")
        String refusedFields() {
            throw new ApiException(List.of(
                    new ApiError.FieldMessage("lineId", "This line does not exist."),
                    new ApiError.FieldMessage("tripId", "This trip does not exist.")));
        }

        @GetMapping("/test/parameter")
        String parameter(@RequestParam LocalDate serviceDate) {
            return serviceDate.toString();
        }

        @GetMapping("/test/code/{code}")
        String code(@PathVariable String code) {
            throw new ApiException(ErrorCode.valueOf(code));
        }

        @GetMapping("/test/crash")
        String crash() {
            throw new IllegalStateException("database password secret-password rejected",
                    new RuntimeException("connection with password secret-password failed"));
        }
    }
}
