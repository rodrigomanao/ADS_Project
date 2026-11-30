package metro.core.orderedstops;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import metro.core.security.TestKeys;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/** Exercises the public API through the real repository and Flyway-seeded H2 database. */
@SpringBootTest
@AutoConfigureMockMvc
class OrderedStopsApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @DynamicPropertySource
    static void applicationProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url",
                () -> "jdbc:h2:mem:ordered_stops_api;MODE=PostgreSQL;DB_CLOSE_DELAY=-1");
        registry.add("spring.datasource.username", () -> "sa");
        registry.add("spring.datasource.password", () -> "");
        registry.add("spring.datasource.hikari.schema", () -> "PUBLIC");
        registry.add("spring.flyway.schemas", () -> "PUBLIC");
        registry.add("spring.flyway.default-schema", () -> "PUBLIC");
        registry.add("metro.jwt.private-key", TestKeys::privateKeyPem);
    }

    @Test
    void seededLinesAndStopsAreAvailableThroughThePublicApi() throws Exception {
        mockMvc.perform(get("/api/v1/lines"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].lineId").value("line-1"))
                .andExpect(jsonPath("$[1].lineId").value("line-2"))
                .andExpect(jsonPath("$[2].lineId").value("line-3"));

        mockMvc.perform(get("/api/v1/lines/line-1/stops"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stops.length()").value(31))
                .andExpect(jsonPath("$.stops[0].name").value("República"))
                .andExpect(jsonPath("$.stops[1].name").value("Mercado"))
                .andExpect(jsonPath("$.stops[30].name").value("Serpins"));

        mockMvc.perform(get("/api/v1/lines/line-3/stops"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stops.length()").value(9))
                .andExpect(jsonPath("$.stops[0].name").value("Coimbra-B"))
                .andExpect(jsonPath("$.stops[4].name").value("Aeminium"))
                .andExpect(jsonPath("$.stops[8].name").value("República"));
    }
}
