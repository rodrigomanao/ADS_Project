package metro.core.orderedstops;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import metro.core.security.TestKeys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/** Exercises the public API through the real repository and Flyway-seeded H2 database. */
@SpringBootTest
@AutoConfigureMockMvc
class OrderedStopsApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcClient jdbc;

    @DynamicPropertySource
    static void applicationProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url",
                () -> "jdbc:h2:mem:ordered_stops_api;MODE=PostgreSQL;DB_CLOSE_DELAY=-1");
        registry.add("metro.outbox.enabled", () -> "false");
        registry.add("spring.datasource.username", () -> "sa");
        registry.add("spring.datasource.password", () -> "");
        registry.add("spring.datasource.hikari.schema", () -> "PUBLIC");
        registry.add("spring.flyway.schemas", () -> "PUBLIC");
        registry.add("spring.flyway.default-schema", () -> "PUBLIC");
        registry.add("metro.jwt.private-key", TestKeys::privateKeyPem);
    }

    @BeforeEach
    void seedDirectionFixture() {
        jdbc.sql("DELETE FROM stop_on_direction WHERE line_id = 'line-1' AND direction_id = 'direction-outbound'")
                .update();
        jdbc.sql("DELETE FROM network_direction WHERE line_id = 'line-1' AND direction_id = 'direction-outbound'")
                .update();
        jdbc.sql("INSERT INTO network_direction (line_id, direction_id, origin_label, destination_label) "
                        + "VALUES ('line-1', 'direction-outbound', 'República', 'Serpins')")
                .update();
        jdbc.sql("INSERT INTO stop_on_direction (line_id, direction_id, position, stop_id) "
                        + "VALUES ('line-1', 'direction-outbound', 1, 'stop-republica'), "
                        + "('line-1', 'direction-outbound', 2, 'stop-serpins')")
                .update();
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

        // line-3 (U3) does not stop at Aeminium: official timetables, corrected by V6.
        mockMvc.perform(get("/api/v1/lines/line-3/stops"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stops.length()").value(8))
                .andExpect(jsonPath("$.stops[0].name").value("Coimbra-B"))
                .andExpect(jsonPath("$.stops[4].name").value("Loja de Cidadão"))
                .andExpect(jsonPath("$.stops[7].name").value("República"));

        // V6: two directions per line, from the official Metro Mondego timetables.
        mockMvc.perform(get("/api/v2/lines"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].directions[?(@.directionId == 'outbound')].originLabel")
                        .value("República"))
                .andExpect(jsonPath("$[0].directions[?(@.directionId == 'outbound')].destinationLabel")
                        .value("Serpins"))
                .andExpect(jsonPath("$[1].directions[?(@.directionId == 'return')].originLabel")
                        .value("Serpins"))
                .andExpect(jsonPath("$[1].directions[?(@.directionId == 'return')].destinationLabel")
                        .value("Coimbra-B"))
                .andExpect(jsonPath("$[2].directions.length()").value(2));
        mockMvc.perform(get("/api/v2/lines/line-2/stops").param("directionId", "return"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stops.length()").value(32))
                .andExpect(jsonPath("$.stops[0].name").value("Serpins"))
                .andExpect(jsonPath("$.stops[31].name").value("Coimbra-B"));
    }

    @Test
    void directionAwareV2EndpointsReturnDirectionsAndOrderedStopsWithoutAuthentication() throws Exception {
        mockMvc.perform(get("/api/v2/lines"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].lineId").value("line-1"))
                .andExpect(jsonPath("$[0].directions[0].directionId").value("direction-outbound"))
                .andExpect(jsonPath("$[0].directions[0].originLabel").value("República"))
                .andExpect(jsonPath("$[0].directions[0].destinationLabel").value("Serpins"));

        mockMvc.perform(get("/api/v2/lines/line-1/stops").param("directionId", "direction-outbound"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lineId").value("line-1"))
                .andExpect(jsonPath("$.directionId").value("direction-outbound"))
                .andExpect(jsonPath("$.stops.length()").value(2))
                .andExpect(jsonPath("$.stops[0].stopId").value("stop-republica"))
                .andExpect(jsonPath("$.stops[1].stopId").value("stop-serpins"));
    }

    @Test
    void directionAwareEndpointDistinguishesMissingLinesAndDirections() throws Exception {
        mockMvc.perform(get("/api/v2/lines/missing/stops").param("directionId", "missing"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("LINE_NOT_FOUND"));

        mockMvc.perform(get("/api/v2/lines/line-1/stops").param("directionId", "missing"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("DIRECTION_NOT_FOUND"));
    }
}
