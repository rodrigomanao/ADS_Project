package metro.core.security;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import metro.core.HealthController;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.test.web.servlet.MockMvc;

/** T009: stateless bearer-token security per contracts/access-token.md (FR-006, FR-007, FR-008). */
@WebMvcTest(HealthController.class)
@TestSecurityConfig
class SecurityConfigTest {

    private static final String PROTECTED = "/api/v1/accounts/me";

    @Autowired
    private MockMvc mockMvc;

    @Test
    void healthStaysPublic() throws Exception {
        mockMvc.perform(get("/health")).andExpect(status().isOk());
    }

    @Test
    void missingTokenIsUnauthenticatedWithTheStructuredBody() throws Exception {
        mockMvc.perform(get(PROTECTED).header(CorrelationIdFilter.HEADER, "corr-1"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(CorrelationIdFilter.HEADER, "corr-1"))
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"))
                .andExpect(jsonPath("$.correlationId").value("corr-1"));
    }

    @Test
    void malformedTokenIsUnauthenticated() throws Exception {
        expectUnauthenticated("not-a-jwt");
    }

    @Test
    void tokenSignedWithAnotherKeyIsUnauthenticated() throws Exception {
        SigningKeys other = SigningKeys.fromPem(TestKeys.newPrivateKeyPem());
        expectUnauthenticated(TestKeys.token(other, SecurityConfig.ISSUER, SecurityConfig.AUDIENCE, "STAFF",
                Instant.now(), Duration.ofHours(8)));
    }

    @Test
    void wrongIssuerOrAudienceIsUnauthenticated() throws Exception {
        expectUnauthenticated(TestKeys.token(TestKeys.signingKeys(), "someone-else", SecurityConfig.AUDIENCE,
                "STAFF", Instant.now(), Duration.ofHours(8)));
        expectUnauthenticated(TestKeys.token(TestKeys.signingKeys(), SecurityConfig.ISSUER, "other-audience",
                "STAFF", Instant.now(), Duration.ofHours(8)));
    }

    @Test
    void expiredTokenIsUnauthenticatedBeyondTheClockSkew() throws Exception {
        expectUnauthenticated(TestKeys.token(TestKeys.signingKeys(), SecurityConfig.ISSUER,
                SecurityConfig.AUDIENCE, "PASSENGER", Instant.now().minus(Duration.ofHours(9)), Duration.ofHours(8)));
    }

    @Test
    void validTokenPassesSecurity() throws Exception {
        // No endpoint exists at this path yet (US4), so a request that passes security ends in 404, not 401.
        mockMvc.perform(get(PROTECTED).header("Authorization", "Bearer " + TestKeys.token("PASSENGER")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    private void expectUnauthenticated(String token) throws Exception {
        mockMvc.perform(get(PROTECTED).header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }
}
