package metro.ticketing.security;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import metro.ticketing.TestTokens;
import metro.ticketing.occupancy.OccupancyController;
import metro.ticketing.occupancy.OccupancyRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/** Without METRO_JWT_PUBLIC_KEY the service runs and refuses every token. */
@WebMvcTest(OccupancyController.class)
@Import({SecurityConfig.class, ErrorResponseWriter.class})
class NoPublicKeyTest {

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private OccupancyRepository occupancy;

    @Test
    void staffTokenIsRefused() throws Exception {
        mvc.perform(get("/api/v1/occupancy/trips").param("serviceDate", "2026-12-01").param("lineId", "line-1")
                        .param("directionId", "outbound")
                        .header("Authorization", "Bearer " + TestTokens.token("STAFF")))
                .andExpect(status().isUnauthorized());
    }
}
