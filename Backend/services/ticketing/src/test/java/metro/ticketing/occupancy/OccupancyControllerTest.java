package metro.ticketing.occupancy;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.stream.IntStream;
import metro.ticketing.TestTokens;
import metro.ticketing.security.ErrorResponseWriter;
import metro.ticketing.security.SecurityConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** 008 contracts/occupancy-api.md; FR-007, FR-010, FR-011; SC-005. */
@WebMvcTest(OccupancyController.class)
@Import({SecurityConfig.class, ErrorResponseWriter.class})
class OccupancyControllerTest {

    private static final LocalDate DAY = LocalDate.of(2026, 12, 1);
    private static final Instant AT = Instant.parse("2026-12-01T08:24:05Z");

    @DynamicPropertySource
    static void key(DynamicPropertyRegistry registry) {
        registry.add("metro.jwt.public-key", TestTokens::publicKeyPem);
    }

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private OccupancyRepository occupancy;

    private static MockHttpServletRequestBuilder trips() {
        return get("/api/v1/occupancy/trips").param("serviceDate", "2026-12-01").param("lineId", "line-1")
                .param("directionId", "outbound");
    }

    @Test
    void tripsNeedAToken() throws Exception {
        mvc.perform(trips()).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"))
                .andExpect(jsonPath("$.correlationId").isNotEmpty());
    }

    @Test
    void tripsRefuseAPassenger() throws Exception {
        mvc.perform(trips().header("Authorization", "Bearer " + TestTokens.token("PASSENGER")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    void tripsRefuseATokenSignedWithAnotherKey() throws Exception {
        expectUnauthenticated(TestTokens.tokenSignedWithAnotherKey("STAFF"));
    }

    @Test
    void tripsRefuseAMalformedToken() throws Exception {
        expectUnauthenticated("x.y.z");
    }

    @Test
    void tripsRefuseATokenOfAnotherIssuer() throws Exception {
        expectUnauthenticated(TestTokens.tokenFromIssuer("someone-else", "STAFF"));
    }

    @Test
    void tripsRefuseATokenForAnotherAudience() throws Exception {
        expectUnauthenticated(TestTokens.tokenForAudience("other-audience", "STAFF"));
    }

    @Test
    void tripsRefuseAnExpiredToken() throws Exception {
        expectUnauthenticated(TestTokens.expiredToken("STAFF"));
    }

    private void expectUnauthenticated(String token) throws Exception {
        mvc.perform(trips().header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @Test
    void tripsGiveStaffTheCountsAndLevels() throws Exception {
        when(occupancy.trips(DAY, "line-1", "outbound")).thenReturn(List.of(
                new OccupancyRepository.TripCount("t-1", DAY, "line-1", "outbound", 41, 80, AT),
                new OccupancyRepository.TripCount("t-2", DAY, "line-1", "outbound", 81, 80, AT)));
        mvc.perform(trips().header("Authorization", "Bearer " + TestTokens.token("STAFF")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.capacity").value(80))
                .andExpect(jsonPath("$.trips[0].tripId").value("t-1"))
                .andExpect(jsonPath("$.trips[0].boardings").value(41))
                .andExpect(jsonPath("$.trips[0].level").value("MEDIUM"))
                .andExpect(jsonPath("$.trips[0].updatedAt").value("2026-12-01T08:24:05Z"))
                .andExpect(jsonPath("$.trips[1].boardings").value(81))
                .andExpect(jsonPath("$.trips[1].level").value("HIGH"));
    }

    @Test
    void tripsRefuseAMalformedDate() throws Exception {
        mvc.perform(get("/api/v1/occupancy/trips").param("serviceDate", "01-12-2026").param("lineId", "line-1")
                        .param("directionId", "outbound")
                        .header("Authorization", "Bearer " + TestTokens.token("STAFF")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PARAMETER"));
    }

    @Test
    void levelsArePublicAndCarryNoNumbers() throws Exception {
        when(occupancy.tripsById(any(), anyList())).thenReturn(List.of(
                new OccupancyRepository.TripCount("t-1", DAY, "line-1", "outbound", 69, 80, AT)));
        mvc.perform(get("/api/v1/occupancy/levels").param("serviceDate", "2026-12-01")
                        .param("tripId", "t-1").param("tripId", "t-2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.levels[0].tripId").value("t-1"))
                .andExpect(jsonPath("$.levels[0].level").value("HIGH"))
                .andExpect(jsonPath("$.levels[1].tripId").value("t-2"))
                .andExpect(jsonPath("$.levels[1].level").value("LOW"))
                .andExpect(content().string(not(containsString("boardings"))))
                .andExpect(content().string(not(containsString("capacity"))));
    }

    @Test
    void levelsRefuseMoreThan50TripsOrNone() throws Exception {
        MockHttpServletRequestBuilder many = get("/api/v1/occupancy/levels").param("serviceDate", "2026-12-01");
        IntStream.rangeClosed(1, 51).forEach(i -> many.param("tripId", "t-" + i));
        mvc.perform(many).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PARAMETER"));
        mvc.perform(get("/api/v1/occupancy/levels").param("serviceDate", "2026-12-01"))
                .andExpect(status().isBadRequest());
    }
}
