package metro.notification.security;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import metro.notification.HealthController;
import metro.notification.TestTokens;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

/** Without METRO_JWT_PUBLIC_KEY the service runs and refuses every token. */
@WebMvcTest(HealthController.class)
@Import({AccessTest.PassengerController.class, SecurityConfig.class, ErrorResponseWriter.class})
class NoPublicKeyTest {

    @Autowired
    private MockMvc mvc;

    @Test
    void runsAndRefusesEveryToken() throws Exception {
        mvc.perform(get("/health")).andExpect(status().isOk());
        mvc.perform(get("/test/passenger").header("Authorization", "Bearer " + TestTokens.token("PASSENGER")))
                .andExpect(status().isUnauthorized());
    }
}
