package metro.core.timetable;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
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

/** Exercises public timetable queries through the real repository and Flyway-migrated H2 database. */
@SpringBootTest
@AutoConfigureMockMvc
class TimetableApiIntegrationTest {

    private static final String LINE_ID = "line-1";
    private static final String DIRECTION_ID = "test-outbound";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcClient jdbc;

    @DynamicPropertySource
    static void applicationProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url",
                () -> "jdbc:h2:mem:timetable_api;MODE=PostgreSQL;DB_CLOSE_DELAY=-1");
        registry.add("metro.outbox.enabled", () -> "false");
        registry.add("spring.datasource.username", () -> "sa");
        registry.add("spring.datasource.password", () -> "");
        registry.add("spring.datasource.hikari.schema", () -> "PUBLIC");
        registry.add("spring.flyway.schemas", () -> "PUBLIC");
        registry.add("spring.flyway.default-schema", () -> "PUBLIC");
        registry.add("metro.jwt.private-key", TestKeys::privateKeyPem);
    }

    @BeforeEach
    void seedTimetableFixture() {
        jdbc.sql("DELETE FROM scheduled_stop_time WHERE line_id = :lineId").param("lineId", LINE_ID).update();
        jdbc.sql("DELETE FROM scheduled_trip WHERE line_id = :lineId").param("lineId", LINE_ID).update();
        jdbc.sql("DELETE FROM timetable_version WHERE line_id = :lineId").param("lineId", LINE_ID).update();
        jdbc.sql("DELETE FROM stop_on_direction WHERE line_id = :lineId").param("lineId", LINE_ID).update();
        jdbc.sql("DELETE FROM network_direction WHERE line_id = :lineId").param("lineId", LINE_ID).update();
        jdbc.sql("""
                        INSERT INTO network_direction (line_id, direction_id, origin_label, destination_label)
                        VALUES (:lineId, :directionId, 'República', 'Serpins')
                        """)
                .param("lineId", LINE_ID)
                .param("directionId", DIRECTION_ID)
                .update();
        jdbc.sql("""
                        INSERT INTO stop_on_direction (line_id, direction_id, position, stop_id)
                        VALUES (:lineId, :directionId, 1, 'stop-republica'),
                               (:lineId, :directionId, 2, 'stop-serpins')
                        """)
                .param("lineId", LINE_ID)
                .param("directionId", DIRECTION_ID)
                .update();

        LocalDate today = LocalDate.now(ZoneId.of("Europe/Lisbon"));
        insertVersion("weekday-current", "WEEKDAY", today.minusDays(1));
        insertVersion("weekday-future", "WEEKDAY", today.plusDays(1));
        insertVersion("saturday-empty", "SATURDAY", today.minusDays(1));
        insertTrip("weekday-current", "trip-current", "23:50:00", "00:10:00");
        insertTrip("weekday-future", "trip-future", "07:00:00", "07:20:00");
    }

    @Test
    void returnsTheCurrentEffectiveVersionInTripAndStopOrder() throws Exception {
        mockMvc.perform(get("/api/v2/lines/{lineId}/timetables", LINE_ID)
                        .param("directionId", DIRECTION_ID)
                        .param("serviceDayType", "WEEKDAY"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lineId").value(LINE_ID))
                .andExpect(jsonPath("$.directionId").value(DIRECTION_ID))
                .andExpect(jsonPath("$.serviceDayType").value("WEEKDAY"))
                .andExpect(jsonPath("$.source.documentName").value("Synthetic test timetable (not official)"))
                .andExpect(jsonPath("$.trips.length()").value(1))
                .andExpect(jsonPath("$.trips[0].tripId").value("trip-current"))
                .andExpect(jsonPath("$.trips[0].stops[0].stopId").value("stop-republica"))
                .andExpect(jsonPath("$.trips[0].stops[0].name").value("República"))
                .andExpect(jsonPath("$.trips[0].stops[0].scheduledTime").value("23:50"))
                .andExpect(jsonPath("$.trips[0].stops[1].stopId").value("stop-serpins"))
                .andExpect(jsonPath("$.trips[0].stops[1].name").value("Serpins"))
                .andExpect(jsonPath("$.trips[0].stops[1].scheduledTime").value("00:10"))
                .andExpect(jsonPath("$.trips[0].stops[1].dayOffset").value(1));
    }

    @Test
    void returnsAnEmptyTripListWhenNoServiceIsPublished() throws Exception {
        mockMvc.perform(get("/api/v2/lines/{lineId}/timetables", LINE_ID)
                        .param("directionId", DIRECTION_ID)
                        .param("serviceDayType", "SUNDAY_OR_HOLIDAY"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.source").doesNotExist())
                .andExpect(jsonPath("$.trips").isEmpty());
    }

    @Test
    void rejectsUnsupportedServiceDayTypesAndUnknownDirections() throws Exception {
        mockMvc.perform(get("/api/v2/lines/{lineId}/timetables", LINE_ID)
                        .param("directionId", DIRECTION_ID)
                        .param("serviceDayType", "HOLIDAY"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SERVICE_DAY_TYPE"));

        mockMvc.perform(get("/api/v2/lines/{lineId}/timetables", LINE_ID)
                        .param("directionId", "missing")
                        .param("serviceDayType", "WEEKDAY"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("DIRECTION_NOT_FOUND"));

        mockMvc.perform(get("/api/v2/lines/{lineId}/timetables", "missing")
                        .param("directionId", DIRECTION_ID)
                        .param("serviceDayType", "WEEKDAY"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("LINE_NOT_FOUND"));
    }

    private void insertVersion(String versionId, String serviceDayType, LocalDate effectiveFrom) {
        jdbc.sql("""
                        INSERT INTO timetable_version (
                            timetable_version_id, line_id, direction_id, service_day_type, source_url,
                            source_document_name, source_document_created_at, retrieved_at, effective_from
                        ) VALUES (
                            :versionId, :lineId, :directionId, :serviceDayType, 'https://example.test/timetable',
                            'Synthetic test timetable (not official)', :createdAt, :retrievedAt, :effectiveFrom
                        )
                        """)
                .param("versionId", versionId)
                .param("lineId", LINE_ID)
                .param("directionId", DIRECTION_ID)
                .param("serviceDayType", serviceDayType)
                .param("createdAt", OffsetDateTime.parse("2026-11-16T00:00:00Z"))
                .param("retrievedAt", OffsetDateTime.parse("2026-11-30T00:00:00Z"))
                .param("effectiveFrom", effectiveFrom)
                .update();
    }

    private void insertTrip(String versionId, String tripId, String originTime, String destinationTime) {
        jdbc.sql("""
                        INSERT INTO scheduled_trip (trip_id, timetable_version_id, line_id, direction_id, sequence)
                        VALUES (:tripId, :versionId, :lineId, :directionId, 1)
                        """)
                .param("tripId", tripId)
                .param("versionId", versionId)
                .param("lineId", LINE_ID)
                .param("directionId", DIRECTION_ID)
                .update();
        insertStopTime(tripId, 1, "stop-republica", originTime, 0);
        insertStopTime(tripId, 2, "stop-serpins", destinationTime, destinationTime.startsWith("00:") ? 1 : 0);
    }

    private void insertStopTime(String tripId, int position, String stopId, String time, int dayOffset) {
        jdbc.sql("""
                        INSERT INTO scheduled_stop_time (
                            trip_id, line_id, direction_id, position, stop_id, local_time, day_offset
                        ) VALUES (:tripId, :lineId, :directionId, :position, :stopId, :localTime, :dayOffset)
                        """)
                .param("tripId", tripId)
                .param("lineId", LINE_ID)
                .param("directionId", DIRECTION_ID)
                .param("position", position)
                .param("stopId", stopId)
                .param("localTime", java.time.LocalTime.parse(time))
                .param("dayOffset", dayOffset)
                .update();
    }
}
