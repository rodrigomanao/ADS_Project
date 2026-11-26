package metro.core.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * T022: the access rule of contracts/access-token.md, section 3 (US3; FR-006, FR-007; SC-002). Two test-only
 * operations, one for passengers and one for staff, each counting the calls that really ran.
 */
@WebMvcTest(controllers = AccessRuleTest.ProfileOnlyController.class)
@Import(AccessRuleTest.ProfileOnlyController.class)
@TestSecurityConfig
class AccessRuleTest {

    private static final AtomicInteger PASSENGER_CALLS = new AtomicInteger();
    private static final AtomicInteger STAFF_CALLS = new AtomicInteger();

    @Autowired
    private MockMvc mockMvc;

    @BeforeEach
    void reset() {
        PASSENGER_CALLS.set(0);
        STAFF_CALLS.set(0);
    }

    @Test
    void anonymousCallerIsUnauthenticated() throws Exception {
        mockMvc.perform(post("/test/passenger-only")).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
        mockMvc.perform(post("/test/staff-only")).andExpect(status().isUnauthorized());

        assertThat(PASSENGER_CALLS.get() + STAFF_CALLS.get()).isZero();
    }

    @Test
    void wrongProfileIsForbiddenAndChangesNothing() throws Exception {
        mockMvc.perform(post("/test/staff-only").header("Authorization", bearer("PASSENGER")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.correlationId").isNotEmpty());
        mockMvc.perform(post("/test/passenger-only").header("Authorization", bearer("STAFF")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));

        assertThat(PASSENGER_CALLS.get() + STAFF_CALLS.get()).isZero();
    }

    @Test
    void rightProfileIsAccepted() throws Exception {
        mockMvc.perform(post("/test/passenger-only").header("Authorization", bearer("PASSENGER")))
                .andExpect(status().isOk());
        mockMvc.perform(post("/test/staff-only").header("Authorization", bearer("STAFF")))
                .andExpect(status().isOk());

        assertThat(PASSENGER_CALLS.get()).isEqualTo(1);
        assertThat(STAFF_CALLS.get()).isEqualTo(1);
    }

    @Test
    void tokenSignedWithAnotherKeyIsUnauthenticated() throws Exception {
        SigningKeys other = SigningKeys.fromPem(TestKeys.newPrivateKeyPem());
        String forged = TestKeys.token(other, SecurityConfig.ISSUER, SecurityConfig.AUDIENCE, "STAFF",
                Instant.now(), Duration.ofHours(8));

        mockMvc.perform(post("/test/staff-only").header("Authorization", "Bearer " + forged))
                .andExpect(status().isUnauthorized());

        assertThat(STAFF_CALLS.get()).isZero();
    }

    private static String bearer(String profile) {
        return "Bearer " + TestKeys.token(profile);
    }

    /** Test-only operations, declared the way real ones are: x-access passenger or staff. */
    @RestController
    static class ProfileOnlyController {

        @PostMapping("/test/passenger-only")
        @PreAuthorize("hasRole('PASSENGER')")
        String passengerOnly() {
            PASSENGER_CALLS.incrementAndGet();
            return "ok";
        }

        @PostMapping("/test/staff-only")
        @PreAuthorize("hasRole('STAFF')")
        String staffOnly() {
            STAFF_CALLS.incrementAndGet();
            return "ok";
        }
    }
}
