package metro.core.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;
import metro.core.PostgresTestSupport;
import metro.core.security.TestKeys;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** T011: POST /api/v1/accounts (US1; FR-001, FR-002, FR-004, FR-012; C-01; A-01). */
@SpringBootTest
@AutoConfigureMockMvc
class RegistrationControllerTest {

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", PostgresTestSupport::jdbcUrl);
        registry.add("spring.datasource.username", PostgresTestSupport.POSTGRES::getUsername);
        registry.add("spring.datasource.password", PostgresTestSupport.POSTGRES::getPassword);
        registry.add("metro.jwt.private-key", TestKeys::privateKeyPem);
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AccountRepository repository;

    @Test
    void validRegistrationCreatesAPassengerAccount() throws Exception {
        String email = unique("Ana.Silva");

        register("  Ana Silva ", email, "correct-horse-1")
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "/api/v1/accounts/me"))
                .andExpect(jsonPath("$.id").isNotEmpty())
                .andExpect(jsonPath("$.name").value("Ana Silva"))
                .andExpect(jsonPath("$.email").value(email.toLowerCase()))
                .andExpect(jsonPath("$.profile").value("PASSENGER"))
                .andExpect(jsonPath("$.createdAt").isNotEmpty())
                .andExpect(content().string(not(containsString("password"))))
                .andExpect(content().string(not(containsString("correct-horse-1"))));

        Account stored = repository.findByEmail(email).orElseThrow();
        assertThat(stored.profile()).isEqualTo(Profile.PASSENGER);
        assertThat(stored.passwordHash()).startsWith("$2").doesNotContain("correct-horse-1");
    }

    @Test
    void missingFieldsAreReportedOneByOne() throws Exception {
        mockMvc.perform(post("/api/v1/accounts").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[*].field", containsInAnyOrder("name", "email", "password")));
    }

    @Test
    void invalidEmailIsRejected() throws Exception {
        register("Ana", "not-an-email", "correct-horse-1")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("email"));
    }

    @Test
    void passwordMustHave8To72Characters() throws Exception {
        register("Ana", unique("short"), "1234567")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("password"));
        register("Ana", unique("long"), "x".repeat(73))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("password"));
        register("Ana", unique("eight"), "12345678").andExpect(status().isCreated());
    }

    @Test
    void nameMustNotBeBlankOrLongerThan100() throws Exception {
        register("   ", unique("blank"), "correct-horse-1")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("name"));
        register("n".repeat(101), unique("longname"), "correct-horse-1")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("name"));
    }

    @Test
    void existingEmailInAnyLetterCaseIsAConflict() throws Exception {
        String email = unique("dup");
        register("Ana", email, "correct-horse-1").andExpect(status().isCreated());

        register("Other", email.toUpperCase(), "another-pass-2")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EMAIL_ALREADY_REGISTERED"));
        assertThat(repository.findByEmail(email).orElseThrow().name()).isEqualTo("Ana");
    }

    private ResultActions register(String name, String email, String password) throws Exception {
        String body = "{\"name\":\"" + name + "\",\"email\":\"" + email + "\",\"password\":\"" + password + "\"}";
        return mockMvc.perform(post("/api/v1/accounts").contentType(MediaType.APPLICATION_JSON).content(body));
    }

    static String unique(String prefix) {
        return prefix + "-" + UUID.randomUUID().toString().substring(0, 8) + "@example.test";
    }
}
