package metro.core.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import metro.core.PostgresTestSupport;
import metro.core.security.TestKeys;
import metro.core.security.TokenService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** T025: GET and PATCH /api/v1/accounts/me (US4; FR-009, P-08). */
@SpringBootTest
@AutoConfigureMockMvc
class OwnAccountControllerTest {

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

    @Autowired
    private TokenService tokens;

    @Test
    void getReturnsOnlyTheCallersAccount() throws Exception {
        Account ana = saved("Ana", Profile.PASSENGER);
        saved("Bruno", Profile.PASSENGER);

        mockMvc.perform(get("/api/v1/accounts/me").header("Authorization", bearer(ana)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(ana.id().toString()))
                .andExpect(jsonPath("$.name").value("Ana"))
                .andExpect(jsonPath("$.email").value(ana.email()))
                .andExpect(jsonPath("$.profile").value("PASSENGER"))
                .andExpect(jsonPath("$.passwordHash").doesNotExist());
    }

    @Test
    void staffCanConsultTheirOwnAccount() throws Exception {
        Account staff = saved("Operations", Profile.STAFF);

        mockMvc.perform(get("/api/v1/accounts/me").header("Authorization", bearer(staff)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile").value("STAFF"));
    }

    @Test
    void passengerChangesTheirNameTrimmed() throws Exception {
        Account ana = saved("Ana", Profile.PASSENGER);

        rename(bearer(ana), "  Ana Costa  ")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Ana Costa"));

        assertThat(repository.findById(ana.id()).orElseThrow().name()).isEqualTo("Ana Costa");
    }

    @Test
    void emptyOrTooLongNameIsRejected() throws Exception {
        Account ana = saved("Ana", Profile.PASSENGER);

        rename(bearer(ana), "   ").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("name"));
        rename(bearer(ana), "n".repeat(101)).andExpect(status().isBadRequest());

        assertThat(repository.findById(ana.id()).orElseThrow().name()).isEqualTo("Ana");
    }

    @Test
    void staffCannotUseThePassengerProfileChange() throws Exception {
        Account staff = saved("Operations", Profile.STAFF);

        rename(bearer(staff), "Someone Else")
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));

        assertThat(repository.findById(staff.id()).orElseThrow().name()).isEqualTo("Operations");
    }

    @Test
    void withoutTokenIsUnauthenticated() throws Exception {
        mockMvc.perform(get("/api/v1/accounts/me")).andExpect(status().isUnauthorized());
        rename(null, "Nobody").andExpect(status().isUnauthorized());
    }

    private ResultActions rename(String authorization, String name) throws Exception {
        var request = patch("/api/v1/accounts/me").contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"" + name + "\"}");
        if (authorization != null) {
            request.header("Authorization", authorization);
        }
        return mockMvc.perform(request);
    }

    private String bearer(Account account) {
        return "Bearer " + tokens.issue(account).value();
    }

    private Account saved(String name, Profile profile) {
        Account account = new Account(UUID.randomUUID(),
                "me-" + UUID.randomUUID().toString().substring(0, 8) + "@example.test", name, "$2a$10$notused",
                profile, OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS));
        repository.insert(account);
        return account;
    }
}
