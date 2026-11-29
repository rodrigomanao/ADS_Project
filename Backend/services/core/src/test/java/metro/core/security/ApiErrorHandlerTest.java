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
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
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

        record Body(@NotBlank String name) {
        }

        @GetMapping("/test/conflict")
        String conflict() {
            throw new ApiException(ErrorCode.EMAIL_ALREADY_REGISTERED);
        }

        @PostMapping("/test/validate")
        String validate(@Valid @RequestBody Body body) {
            return body.name();
        }

        @GetMapping("/test/crash")
        String crash() {
            throw new IllegalStateException("database password secret-password rejected",
                    new RuntimeException("connection with password secret-password failed"));
        }
    }
}
