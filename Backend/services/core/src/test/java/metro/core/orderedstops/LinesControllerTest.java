package metro.core.orderedstops;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import metro.core.security.ApiErrorHandler;
import metro.core.security.CorrelationIdFilter;
import metro.core.security.TestSecurityConfig;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.test.web.servlet.MockMvc;

/** Contract and public-access tests for RF-01/RF-02 line consultation. */
@WebMvcTest(LinesController.class)
@Import({OrderedStopsQuery.class, ApiErrorHandler.class, LinesControllerTest.RepositoryConfiguration.class})
@TestSecurityConfig
class LinesControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private StubNetworkRepository repository;

    @BeforeEach
    void resetRepository() {
        repository.reset();
    }

    @Test
    void listsAvailableLinesWithoutAuthentication() throws Exception {
        mockMvc.perform(get("/api/v1/lines"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].lineId").value("line-1"))
                .andExpect(jsonPath("$[0].designation").value("Line 1"))
                .andExpect(jsonPath("$[1].lineId").value("line-2"));
    }

    @Test
    void returnsTheSelectedLinesStopsInPositionOrderWithoutAuthentication() throws Exception {
        mockMvc.perform(get("/api/v1/lines/line-1/stops"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lineId").value("line-1"))
                .andExpect(jsonPath("$.stops.length()").value(3))
                .andExpect(jsonPath("$.stops[0].stopId").value("stop-a"))
                .andExpect(jsonPath("$.stops[0].name").value("A"))
                .andExpect(jsonPath("$.stops[1].name").value("B"))
                .andExpect(jsonPath("$.stops[2].name").value("C"));
    }

    @Test
    void returnsNotFoundForAnUnknownLine() throws Exception {
        mockMvc.perform(get("/api/v1/lines/line-missing/stops"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("LINE_NOT_FOUND"));
    }

    @Test
    void returnsAnEmptyListForAnExistingLineWithoutStops() throws Exception {
        mockMvc.perform(get("/api/v1/lines/line-empty/stops"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lineId").value("line-empty"))
                .andExpect(jsonPath("$.stops").isEmpty());
    }

    @Test
    void reportsDatabaseResourceFailureAsUnavailable() throws Exception {
        repository.setUnavailable(true);

        mockMvc.perform(get("/api/v1/lines/line-1/stops")
                        .header(CorrelationIdFilter.HEADER, "corr-network"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(header().string(CorrelationIdFilter.HEADER, "corr-network"))
                .andExpect(jsonPath("$.code").value("SERVICE_UNAVAILABLE"))
                .andExpect(jsonPath("$.correlationId").value("corr-network"));
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class RepositoryConfiguration {
        @Bean
        StubNetworkRepository networkRepository() {
            return new StubNetworkRepository();
        }
    }

    static class StubNetworkRepository implements NetworkRepository {

        private boolean unavailable;

        void reset() {
            unavailable = false;
        }

        void setUnavailable(boolean unavailable) {
            this.unavailable = unavailable;
        }

        @Override
        public List<NetworkLine> findAllLines() {
            checkAvailable();
            return List.of(new NetworkLine("line-1", "Line 1"), new NetworkLine("line-2", "Line 2"));
        }

        @Override
        public boolean existsLine(String lineId) {
            checkAvailable();
            return Map.of("line-1", true, "line-2", true, "line-empty", true).containsKey(lineId);
        }

        @Override
        public List<StopOnLine> findByLineId(String lineId) {
            checkAvailable();
            return switch (lineId) {
                case "line-1" -> List.of(
                        new StopOnLine("stop-c", "C", 3),
                        new StopOnLine("stop-a", "A", 1),
                        new StopOnLine("stop-b", "B", 2));
                case "line-2" -> List.of(new StopOnLine("stop-x", "X", 1));
                case "line-empty" -> List.of();
                default -> List.of();
            };
        }

        private void checkAvailable() {
            if (unavailable) {
                throw new DataAccessResourceFailureException("test database unavailable");
            }
        }
    }
}
