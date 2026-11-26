package metro.core.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.crypto.RSASSAVerifier;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import metro.core.PostgresTestSupport;
import metro.core.account.AccountRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.json.JsonMapper;

/** T016: POST /api/v1/auth/login and the token of contracts/access-token.md (US2; FR-003, FR-011; C-02). */
@SpringBootTest
@AutoConfigureMockMvc
class LoginControllerTest {

    static final String STAFF_EMAIL = "staff.login@example.test";
    static final String STAFF_PASSWORD = "staff-pass-123";

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", PostgresTestSupport::jdbcUrl);
        registry.add("spring.datasource.username", PostgresTestSupport.POSTGRES::getUsername);
        registry.add("spring.datasource.password", PostgresTestSupport.POSTGRES::getPassword);
        registry.add("metro.jwt.private-key", TestKeys::privateKeyPem);
        registry.add("metro.staff-seed.accounts", () -> STAFF_EMAIL + ":Staff Member:" + STAFF_PASSWORD);
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AccountRepository repository;

    @Autowired
    private JsonMapper jsonMapper;

    @Test
    void passengerSignsInAndGetsAContractToken() throws Exception {
        String email = "login-" + UUID.randomUUID().toString().substring(0, 8) + "@example.test";
        mockMvc.perform(post("/api/v1/accounts").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Ana\",\"email\":\"" + email + "\",\"password\":\"correct-horse-1\"}"))
                .andExpect(status().isCreated());

        String body = login(email.toUpperCase(), "correct-horse-1")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.expiresIn").value(28800))
                .andExpect(jsonPath("$.profile").value("PASSENGER"))
                .andReturn().getResponse().getContentAsString();

        SignedJWT jwt = SignedJWT.parse(jsonMapper.readTree(body).get("accessToken").asString());
        assertThat(jwt.getHeader().getAlgorithm()).isEqualTo(JWSAlgorithm.RS256);
        assertThat(jwt.getHeader().getKeyID()).isEqualTo("metro-core-1");
        assertThat(jwt.verify(new RSASSAVerifier(TestKeys.signingKeys().publicKey()))).isTrue();
        JWTClaimsSet claims = jwt.getJWTClaimsSet();
        assertThat(claims.getIssuer()).isEqualTo("metro-core");
        assertThat(claims.getAudience()).containsExactly("metro");
        assertThat(claims.getSubject()).isEqualTo(repository.findByEmail(email).orElseThrow().id().toString());
        assertThat(claims.getStringClaim("profile")).isEqualTo("PASSENGER");
        assertThat(Duration.between(claims.getIssueTime().toInstant(), claims.getExpirationTime().toInstant()))
                .isEqualTo(Duration.ofHours(8));
        assertThat(claims.getClaims()).doesNotContainKeys("email", "name", "password");
    }

    @Test
    void seededStaffSignsInWithTheStaffProfile() throws Exception {
        login(STAFF_EMAIL, STAFF_PASSWORD)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile").value("STAFF"));
    }

    @Test
    void wrongPasswordAndUnknownEmailGiveTheSameAnswer() throws Exception {
        String wrongPassword = login(STAFF_EMAIL, "not-the-password")
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"))
                .andReturn().getResponse().getContentAsString();
        String unknownEmail = login("nobody@example.test", "not-the-password")
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"))
                .andReturn().getResponse().getContentAsString();

        assertThat(jsonMapper.readTree(wrongPassword).get("message"))
                .isEqualTo(jsonMapper.readTree(unknownEmail).get("message"));
    }

    @Test
    void missingFieldsAreAValidationError() throws Exception {
        mockMvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void expiredTokenIsRefused() throws Exception {
        String expired = TestKeys.token(TestKeys.signingKeys(), "metro-core", "metro", "PASSENGER",
                Instant.now().minus(Duration.ofHours(9)), Duration.ofHours(8));

        mockMvc.perform(get("/api/v1/accounts/me").header("Authorization", "Bearer " + expired))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @Test
    void jwksPublishesOnlyThePublicKey() throws Exception {
        mockMvc.perform(get("/.well-known/jwks.json"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.keys.length()").value(1))
                .andExpect(jsonPath("$.keys[0].kid").value("metro-core-1"))
                .andExpect(jsonPath("$.keys[0].kty").value("RSA"))
                .andExpect(jsonPath("$.keys[0].n").isNotEmpty())
                .andExpect(jsonPath("$.keys[0].d").doesNotExist());
    }

    private ResultActions login(String email, String password) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}"));
    }
}
