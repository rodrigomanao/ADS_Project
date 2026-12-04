package metro.notification.security;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.stream.Stream;
import metro.notification.HealthController;
import metro.notification.TestTokens;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** 009 T006: who may call a passenger operation (FR-020; 005 contracts/access-token.md). */
@WebMvcTest({AccessTest.PassengerController.class, HealthController.class})
@Import({AccessTest.PassengerController.class, SecurityConfig.class, ErrorResponseWriter.class})
class AccessTest {

    @DynamicPropertySource
    static void key(DynamicPropertyRegistry registry) {
        registry.add("metro.jwt.public-key", TestTokens::publicKeyPem);
    }

    @Autowired
    private MockMvc mvc;

    static Stream<String> refusedTokens() {
        String valid = TestTokens.token("PASSENGER");
        return Stream.of(
                "not-a-token",
                valid.substring(0, valid.lastIndexOf('.') + 1),
                TestTokens.expiredToken("PASSENGER"),
                TestTokens.tokenSignedWithAnotherKey("PASSENGER"),
                TestTokens.tokenFromIssuer("another-issuer", "PASSENGER"),
                TestTokens.tokenForAudience("another-audience", "PASSENGER"),
                TestTokens.tokenSignedWithThePublicKeyAsSecret("PASSENGER"),
                TestTokens.unsignedToken("PASSENGER"));
    }

    @ParameterizedTest
    @MethodSource("refusedTokens")
    void refusesATokenThatIsNotCores(String token) throws Exception {
        mvc.perform(get("/test/passenger").header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"))
                .andExpect(content().string(not(containsString(token))));
    }

    @Test
    void refusesAVisitor() throws Exception {
        mvc.perform(get("/test/passenger").header(CorrelationIdFilter.HEADER, "abc-123"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"))
                .andExpect(jsonPath("$.message").isNotEmpty())
                .andExpect(jsonPath("$.correlationId").value("abc-123"))
                .andExpect(header().string(CorrelationIdFilter.HEADER, "abc-123"));
    }

    @Test
    void refusesStaff() throws Exception {
        mvc.perform(get("/test/passenger").header("Authorization", "Bearer " + TestTokens.token("STAFF")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.correlationId").isNotEmpty());
    }

    @Test
    void letsAPassengerIn() throws Exception {
        mvc.perform(get("/test/passenger").header("Authorization", "Bearer " + TestTokens.token("PASSENGER")))
                .andExpect(status().isOk())
                .andExpect(content().string(TestTokens.ACCOUNT));
    }

    @Test
    void onlyReadingTheHealthIsPublic() throws Exception {
        mvc.perform(get("/health")).andExpect(status().isOk());
        mvc.perform(post("/health")).andExpect(status().isUnauthorized());
        mvc.perform(get("/anything")).andExpect(status().isUnauthorized());
    }

    @Test
    void aMalformedCorrelationIdIsReplaced() throws Exception {
        mvc.perform(get("/test/passenger").header(CorrelationIdFilter.HEADER, "bad id<script>"))
                .andExpect(content().string(not(containsString("script"))))
                .andExpect(jsonPath("$.correlationId").isNotEmpty());
    }

    /** Test-only passenger operation. */
    @RestController
    static class PassengerController {

        @GetMapping("/test/passenger")
        @PreAuthorize("hasRole('PASSENGER')")
        String passenger(@AuthenticationPrincipal Jwt token) {
            return token.getSubject();
        }
    }
}
