package metro.core.timetable;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * Staff maintenance of stop sequences and timetable versions (feature 003, US3, T018): staff authorization (Q-05),
 * input validation, preserved versions and future-only effective dates (Q-06); propagation of stop-order changes
 * (D-5, T030). Run on H2 by {@link TimetableMaintenanceApiIntegrationTest} and on PostgreSQL by
 * {@link TimetableMaintenancePostgresIntegrationTest}.
 */
@SpringBootTest
@AutoConfigureMockMvc
abstract class AbstractTimetableMaintenanceApiTest {

    private static final String LINE_ID = "line-1";
    private static final String DIRECTION_ID = "maintenance-outbound";
    private static final String TIMETABLE_URL =
            "/api/v2/staff/lines/{lineId}/directions/{directionId}/timetables/{serviceDayType}";
    private static final String STOPS_URL = "/api/v2/staff/lines/{lineId}/directions/{directionId}/stops";
    private static final ZoneId NETWORK_ZONE = ZoneId.of("Europe/Lisbon");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private TimetableRepository timetables;

    @BeforeEach
    void seedDirection() {
        jdbc.sql("""
                        DELETE FROM scheduled_stop_time WHERE line_id = :lineId AND direction_id = :directionId
                        """).param("lineId", LINE_ID).param("directionId", DIRECTION_ID).update();
        jdbc.sql("DELETE FROM scheduled_trip WHERE line_id = :lineId AND direction_id = :directionId")
                .param("lineId", LINE_ID).param("directionId", DIRECTION_ID).update();
        jdbc.sql("DELETE FROM timetable_version WHERE line_id = :lineId AND direction_id = :directionId")
                .param("lineId", LINE_ID).param("directionId", DIRECTION_ID).update();
        jdbc.sql("DELETE FROM stop_on_direction WHERE line_id = :lineId AND direction_id = :directionId")
                .param("lineId", LINE_ID).param("directionId", DIRECTION_ID).update();
        jdbc.sql("DELETE FROM network_direction WHERE line_id = :lineId AND direction_id = :directionId")
                .param("lineId", LINE_ID).param("directionId", DIRECTION_ID).update();
        jdbc.sql("DELETE FROM network_stop WHERE id IN ('stop-paco-do-conde', 'stop-serpins-2')").update();
        jdbc.sql("UPDATE network_stop SET name = 'República' WHERE id = 'stop-republica'").update();
        jdbc.sql("""
                        INSERT INTO network_direction (line_id, direction_id, origin_label, destination_label)
                        VALUES (:lineId, :directionId, 'República', 'Serpins')
                        """)
                .param("lineId", LINE_ID).param("directionId", DIRECTION_ID).update();
        jdbc.sql("""
                        INSERT INTO stop_on_direction (line_id, direction_id, position, stop_id)
                        VALUES (:lineId, :directionId, 1, 'stop-republica'),
                               (:lineId, :directionId, 2, 'stop-serpins')
                        """)
                .param("lineId", LINE_ID).param("directionId", DIRECTION_ID).update();
        jdbc.sql("""
                        INSERT INTO timetable_version (
                            timetable_version_id, line_id, direction_id, service_day_type, source_url,
                            source_document_name, source_document_created_at, retrieved_at, effective_from
                        ) VALUES (
                            'maintenance-current', :lineId, :directionId, 'WEEKDAY', 'https://example.test/current',
                            'Synthetic current timetable (not official)', :createdAt, :createdAt, :effectiveFrom
                        )
                        """)
                .param("lineId", LINE_ID).param("directionId", DIRECTION_ID)
                .param("createdAt", OffsetDateTime.parse("2026-11-16T00:00:00Z"))
                .param("effectiveFrom", today().minusDays(10))
                .update();
        jdbc.sql("""
                        INSERT INTO scheduled_trip (trip_id, timetable_version_id, line_id, direction_id, sequence)
                        VALUES ('maintenance-current-trip', 'maintenance-current', :lineId, :directionId, 1)
                        """)
                .param("lineId", LINE_ID).param("directionId", DIRECTION_ID).update();
        jdbc.sql("""
                        INSERT INTO scheduled_stop_time (
                            trip_id, line_id, direction_id, position, stop_id, local_time, day_offset
                        ) VALUES
                            ('maintenance-current-trip', :lineId, :directionId, 1, 'stop-republica', '06:00:00', 0),
                            ('maintenance-current-trip', :lineId, :directionId, 2, 'stop-serpins', '06:40:00', 0)
                        """)
                .param("lineId", LINE_ID).param("directionId", DIRECTION_ID).update();
    }

    @Test
    void staffSavesAFutureVersionAndKeepsThePreviousOne() throws Exception {
        LocalDate tomorrow = today().plusDays(1);

        mockMvc.perform(asStaff(putTimetable("WEEKDAY", timetableBody(tomorrow, "07:00", "07:45"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.timetableVersionId").isNotEmpty())
                .andExpect(jsonPath("$.lineId").value(LINE_ID))
                .andExpect(jsonPath("$.directionId").value(DIRECTION_ID))
                .andExpect(jsonPath("$.serviceDayType").value("WEEKDAY"))
                .andExpect(jsonPath("$.effectiveFrom").value(tomorrow.toString()));

        // Q-06: today's passengers keep today's timetable.
        mockMvc.perform(get("/api/v2/lines/{lineId}/timetables", LINE_ID)
                        .param("directionId", DIRECTION_ID)
                        .param("serviceDayType", "WEEKDAY"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trips[0].tripId").value("maintenance-current-trip"))
                .andExpect(jsonPath("$.trips[0].stops[0].scheduledTime").value("06:00"));

        // From the effective date on, the new version applies, with the given source.
        TimetableSnapshot fromTomorrow = timetables
                .findEffective(LINE_ID, DIRECTION_ID, ServiceDayType.WEEKDAY, tomorrow)
                .orElseThrow();
        assertThat(fromTomorrow.source().documentName()).isEqualTo("Synthetic staff timetable (not official)");
        assertThat(fromTomorrow.trips()).hasSize(1);
        assertThat(fromTomorrow.trips().get(0).stops())
                .extracting(stop -> stop.stopId() + "@" + stop.localTime())
                .containsExactly("stop-republica@07:00", "stop-serpins@07:45");

        // The previous version is preserved, not overwritten.
        assertThat(versionCount()).isEqualTo(2);
        assertThat(timetables.findEffective(LINE_ID, DIRECTION_ID, ServiceDayType.WEEKDAY, today().minusDays(1))
                .orElseThrow().trips().get(0).tripId()).isEqualTo("maintenance-current-trip");
    }

    @Test
    void sameDayAndPastChangesAreRejected() throws Exception {
        mockMvc.perform(asStaff(putTimetable("WEEKDAY", timetableBody(today(), "07:00", "07:45"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("EFFECTIVE_DATE_NOT_FUTURE"));
        mockMvc.perform(asStaff(putTimetable("WEEKDAY", timetableBody(today().minusDays(1), "07:00", "07:45"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("EFFECTIVE_DATE_NOT_FUTURE"));
        assertThat(versionCount()).isEqualTo(1);
    }

    @Test
    void aSecondVersionForTheSameEffectiveDateIsAConflict() throws Exception {
        LocalDate tomorrow = today().plusDays(1);
        mockMvc.perform(asStaff(putTimetable("SATURDAY", timetableBody(tomorrow, "07:00", "07:45"))))
                .andExpect(status().isCreated());
        mockMvc.perform(asStaff(putTimetable("SATURDAY", timetableBody(tomorrow, "08:00", "08:45"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TIMETABLE_VERSION_EXISTS"));
    }

    @Test
    void stopTimesMustFollowTheDirectionAndGoForward() throws Exception {
        LocalDate tomorrow = today().plusDays(1);
        String reversedStops = """
                {"effectiveFrom": "%s", "source": %s, "trips": [{"stops": [
                    {"stopId": "stop-serpins", "scheduledTime": "07:00", "dayOffset": 0},
                    {"stopId": "stop-republica", "scheduledTime": "07:45", "dayOffset": 0}]}]}
                """.formatted(tomorrow, source());
        String unknownStop = """
                {"effectiveFrom": "%s", "source": %s, "trips": [{"stops": [
                    {"stopId": "stop-nowhere", "scheduledTime": "07:00", "dayOffset": 0}]}]}
                """.formatted(tomorrow, source());

        mockMvc.perform(asStaff(putTimetable("WEEKDAY", reversedStops)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_TIMETABLE"));
        mockMvc.perform(asStaff(putTimetable("WEEKDAY", unknownStop)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_TIMETABLE"));
        mockMvc.perform(asStaff(putTimetable("WEEKDAY", timetableBody(tomorrow, "07:45", "07:00"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_TIMETABLE"));
        assertThat(versionCount()).isEqualTo(1);
    }

    @Test
    void afterMidnightTimesUseADayOffset() throws Exception {
        LocalDate tomorrow = today().plusDays(1);
        String body = """
                {"effectiveFrom": "%s", "source": %s, "trips": [{"stops": [
                    {"stopId": "stop-republica", "scheduledTime": "23:50", "dayOffset": 0},
                    {"stopId": "stop-serpins", "scheduledTime": "00:20", "dayOffset": 1}]}]}
                """.formatted(tomorrow, source());
        mockMvc.perform(asStaff(putTimetable("WEEKDAY", body))).andExpect(status().isCreated());
    }

    @Test
    void missingFieldsAndUnknownTargetsAreRejected() throws Exception {
        mockMvc.perform(asStaff(putTimetable("WEEKDAY", "{\"trips\": []}")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        mockMvc.perform(asStaff(putTimetable("HOLIDAY", timetableBody(today().plusDays(1), "07:00", "07:45"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SERVICE_DAY_TYPE"));
        mockMvc.perform(asStaff(put(TIMETABLE_URL, LINE_ID, "missing", "WEEKDAY")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(timetableBody(today().plusDays(1), "07:00", "07:45"))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("DIRECTION_NOT_FOUND"));
        mockMvc.perform(asStaff(put(TIMETABLE_URL, "missing", DIRECTION_ID, "WEEKDAY")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(timetableBody(today().plusDays(1), "07:00", "07:45"))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("LINE_NOT_FOUND"));
    }

    @Test
    void onlyStaffMayMaintainTimetablesAndStops() throws Exception {
        String body = timetableBody(today().plusDays(1), "07:00", "07:45");
        mockMvc.perform(putTimetable("WEEKDAY", body))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
        mockMvc.perform(putTimetable("WEEKDAY", body)
                        .header("Authorization", "Bearer " + TestKeys.token("PASSENGER")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mockMvc.perform(putStops(stops("stop-republica", "stop-serpins"))
                        .header("Authorization", "Bearer " + TestKeys.token("PASSENGER")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        assertThat(versionCount()).isEqualTo(1);
    }

    @Test
    void staffExtendsTheStopSequenceWithoutBreakingPublishedTimetables() throws Exception {
        mockMvc.perform(asStaff(putStops(stops("stop-republica", "stop-serpins", "stop-coimbra-b"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stops.length()").value(3))
                .andExpect(jsonPath("$.stops[2].stopId").value("stop-coimbra-b"));

        mockMvc.perform(get("/api/v2/lines/{lineId}/stops", LINE_ID).param("directionId", DIRECTION_ID))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stops[0].stopId").value("stop-republica"))
                .andExpect(jsonPath("$.stops[1].stopId").value("stop-serpins"))
                .andExpect(jsonPath("$.stops[2].stopId").value("stop-coimbra-b"));
    }

    @Test
    void movingAStopSoThatTimesGoBackwardsIsRefusedUntilStaffTypeNewTimes() throws Exception {
        // FR-010 (D-5, 2026-12-03): the swap would make the trip go 06:40 -> 06:00, so it is refused and nothing
        // changes. This replaces the assertion of 2026-12-02 that the swap was saved as it was.
        mockMvc.perform(asStaff(putStops(stops("stop-serpins", "stop-republica"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STOP_TIMES_NOT_INCREASING"));
        mockMvc.perform(get("/api/v2/lines/{lineId}/stops", LINE_ID).param("directionId", DIRECTION_ID))
                .andExpect(jsonPath("$.stops[0].stopId").value("stop-republica"));

        // With the time staff typed, the change is saved and the other time follows its stop.
        mockMvc.perform(asStaff(putStops("""
                        {"stops": [{"stopId": "stop-serpins"}, {"stopId": "stop-republica"}],
                         "stopTimes": [{"tripId": "maintenance-current-trip", "stopId": "stop-republica",
                                        "scheduledTime": "07:10", "dayOffset": 0}]}
                        """)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stops[0].stopId").value("stop-serpins"));

        mockMvc.perform(get("/api/v2/lines/{lineId}/timetables", LINE_ID)
                        .param("directionId", DIRECTION_ID)
                        .param("serviceDayType", "WEEKDAY"))
                .andExpect(jsonPath("$.trips[0].stops[0].stopId").value("stop-serpins"))
                .andExpect(jsonPath("$.trips[0].stops[0].scheduledTime").value("06:40"))
                .andExpect(jsonPath("$.trips[0].stops[1].stopId").value("stop-republica"))
                .andExpect(jsonPath("$.trips[0].stops[1].scheduledTime").value("07:10"));
    }

    @Test
    void stopSequencesMustNameExistingStops() throws Exception {
        mockMvc.perform(asStaff(putStops(stops("stop-republica", "stop-nowhere"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_STOP_SEQUENCE"));
        mockMvc.perform(asStaff(putStops("{\"stops\": []}")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void staffInsertsANewStopBetweenPublishedStopsAndTheTimesFollow() throws Exception {
        mockMvc.perform(asStaff(putStops("""
                        {"stops": [{"stopId": "stop-republica"}, {"name": "Paço do Conde"}, {"stopId": "stop-serpins"}]}
                        """)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stops.length()").value(3))
                .andExpect(jsonPath("$.stops[1].stopId").value("stop-paco-do-conde"))
                .andExpect(jsonPath("$.stops[1].name").value("Paço do Conde"))
                .andExpect(jsonPath("$.stops[2].stopId").value("stop-serpins"));

        // The published trip keeps both of its times; Serpins is now the third stop.
        mockMvc.perform(get("/api/v2/lines/{lineId}/timetables", LINE_ID)
                        .param("directionId", DIRECTION_ID)
                        .param("serviceDayType", "WEEKDAY"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trips[0].stops.length()").value(2))
                .andExpect(jsonPath("$.trips[0].stops[0].stopId").value("stop-republica"))
                .andExpect(jsonPath("$.trips[0].stops[1].stopId").value("stop-serpins"))
                .andExpect(jsonPath("$.trips[0].stops[1].scheduledTime").value("06:40"));
        assertThat(jdbc.sql("""
                        SELECT position FROM scheduled_stop_time
                        WHERE trip_id = 'maintenance-current-trip' AND stop_id = 'stop-serpins'
                        """).query(Integer.class).single()).isEqualTo(3);

        // The new stop can be used by a new timetable version.
        String body = """
                {"effectiveFrom": "%s", "trips": [{"stops": [
                    {"stopId": "stop-republica", "scheduledTime": "07:00", "dayOffset": 0},
                    {"stopId": "stop-paco-do-conde", "scheduledTime": "07:10", "dayOffset": 0},
                    {"stopId": "stop-serpins", "scheduledTime": "07:45", "dayOffset": 0}]}]}
                """.formatted(today().plusDays(1));
        mockMvc.perform(asStaff(putTimetable("WEEKDAY", body))).andExpect(status().isCreated());
    }

    @Test
    void aSecondNewStopWithTheSameNameGetsItsOwnIdentifier() throws Exception {
        mockMvc.perform(asStaff(putStops("""
                        {"stops": [{"stopId": "stop-republica"}, {"stopId": "stop-serpins"}, {"name": "Serpins"}]}
                        """)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stops[2].stopId").value("stop-serpins-2"));
    }

    @Test
    void aStopIdLongerThanItsColumnIsRejected() throws Exception {
        String body = timetableBody(today().plusDays(1), "07:00", "07:45").replace("stop-republica", "s".repeat(256));
        mockMvc.perform(asStaff(putTimetable("WEEKDAY", body)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("trips[0].stops[0].stopId"));
    }

    @Test
    void anEntryMustNameAStop() throws Exception {
        mockMvc.perform(asStaff(putStops("{\"stops\": [{}]}")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void removingAStopDeletesItsTimesAndReplacingItKeepsTheOthers() throws Exception {
        mockMvc.perform(asStaff(putStops("""
                        {"stops": [{"stopId": "stop-republica"}, {"stopId": "stop-coimbra-b"}]}
                        """)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stops.length()").value(2))
                .andExpect(jsonPath("$.stops[1].stopId").value("stop-coimbra-b"));

        mockMvc.perform(get("/api/v2/lines/{lineId}/timetables", LINE_ID)
                        .param("directionId", DIRECTION_ID)
                        .param("serviceDayType", "WEEKDAY"))
                .andExpect(jsonPath("$.trips[0].stops.length()").value(1))
                .andExpect(jsonPath("$.trips[0].stops[0].stopId").value("stop-republica"));

        // A trip left without any time is removed.
        mockMvc.perform(asStaff(putStops(stops("stop-coimbra-b")))).andExpect(status().isOk());
        mockMvc.perform(get("/api/v2/lines/{lineId}/timetables", LINE_ID)
                        .param("directionId", DIRECTION_ID)
                        .param("serviceDayType", "WEEKDAY"))
                .andExpect(jsonPath("$.trips").isEmpty());
    }

    @Test
    void anEntryWithAnIdentifierAndANameRenamesTheStop() throws Exception {
        mockMvc.perform(asStaff(putStops("""
                        {"stops": [{"stopId": "stop-republica", "name": "Praça da República"},
                                   {"stopId": "stop-serpins"}]}
                        """)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stops[0].stopId").value("stop-republica"))
                .andExpect(jsonPath("$.stops[0].name").value("Praça da República"));
    }

    @Test
    void aTimetableVersionMayHaveNoSource() throws Exception {
        LocalDate tomorrow = today().plusDays(1);
        String body = """
                {"effectiveFrom": "%s", "trips": [{"stops": [
                    {"stopId": "stop-republica", "scheduledTime": "08:00", "dayOffset": 0},
                    {"stopId": "stop-serpins", "scheduledTime": "08:40", "dayOffset": 0}]}]}
                """.formatted(tomorrow);
        mockMvc.perform(asStaff(putTimetable("WEEKDAY", body))).andExpect(status().isCreated());

        TimetableSnapshot fromTomorrow = timetables
                .findEffective(LINE_ID, DIRECTION_ID, ServiceDayType.WEEKDAY, tomorrow)
                .orElseThrow();
        assertThat(fromTomorrow.source()).isNull();
        assertThat(fromTomorrow.trips()).hasSize(1);
    }

    // ---- D-5 (FR-008 to FR-010): propagation over a synthetic network --------------------------------------------
    //
    // prop-a/out: s1 s2 s3 s4    prop-a/ret: s4 s3 s2 s1
    // prop-b/out: s5 s2 s3       prop-b/ret: s3 s2 s5
    // Every direction has one weekday trip whose times increase along its stops.

    private static final String PROP_STOPS_URL = "/api/v2/staff/lines/{lineId}/directions/{directionId}/stops";
    private static final String PREVIEW_URL = PROP_STOPS_URL + "/preview";

    private void seedPropagationNetwork() {
        clearPropagationNetwork();
        jdbc.sql("""
                        INSERT INTO network_stop (id, name) VALUES ('prop-s1', 'P1'), ('prop-s2', 'P2'),
                            ('prop-s3', 'P3'), ('prop-s4', 'P4'), ('prop-s5', 'P5')
                        """).update();
        jdbc.sql("INSERT INTO network_line (id, designation) VALUES ('prop-a', 'Prop A'), ('prop-b', 'Prop B')")
                .update();
        direction("prop-a", "out", "prop-s1", "prop-s2", "prop-s3", "prop-s4");
        direction("prop-a", "ret", "prop-s4", "prop-s3", "prop-s2", "prop-s1");
        direction("prop-b", "out", "prop-s5", "prop-s2", "prop-s3");
        direction("prop-b", "ret", "prop-s3", "prop-s2", "prop-s5");
    }

    private void direction(String lineId, String directionId, String... stopIds) {
        jdbc.sql("""
                        INSERT INTO network_direction (line_id, direction_id, origin_label, destination_label)
                        VALUES (:lineId, :directionId, 'From', 'To')
                        """).param("lineId", lineId).param("directionId", directionId).update();
        String version = lineId + "-" + directionId + "-v";
        String trip = lineId + "-" + directionId + "-trip";
        jdbc.sql("""
                        INSERT INTO timetable_version (timetable_version_id, line_id, direction_id, service_day_type,
                            effective_from) VALUES (:version, :lineId, :directionId, 'WEEKDAY', :from)
                        """)
                .param("version", version).param("lineId", lineId).param("directionId", directionId)
                .param("from", today().minusDays(5)).update();
        jdbc.sql("""
                        INSERT INTO scheduled_trip (trip_id, timetable_version_id, line_id, direction_id, sequence)
                        VALUES (:trip, :version, :lineId, :directionId, 1)
                        """)
                .param("trip", trip).param("version", version).param("lineId", lineId)
                .param("directionId", directionId).update();
        for (int index = 0; index < stopIds.length; index++) {
            jdbc.sql("""
                            INSERT INTO stop_on_direction (line_id, direction_id, position, stop_id)
                            VALUES (:lineId, :directionId, :position, :stopId)
                            """)
                    .param("lineId", lineId).param("directionId", directionId)
                    .param("position", index + 1).param("stopId", stopIds[index]).update();
            jdbc.sql("""
                            INSERT INTO scheduled_stop_time (trip_id, line_id, direction_id, position, stop_id,
                                local_time, day_offset)
                            VALUES (:trip, :lineId, :directionId, :position, :stopId, :time, 0)
                            """)
                    .param("trip", trip).param("lineId", lineId).param("directionId", directionId)
                    .param("position", index + 1).param("stopId", stopIds[index])
                    .param("time", java.time.LocalTime.of(10, 0).plusMinutes(5L * index)).update();
        }
    }

    private void clearPropagationNetwork() {
        jdbc.sql("DELETE FROM scheduled_stop_time WHERE line_id LIKE 'prop-%'").update();
        jdbc.sql("DELETE FROM scheduled_trip WHERE line_id LIKE 'prop-%'").update();
        jdbc.sql("DELETE FROM timetable_version WHERE line_id LIKE 'prop-%'").update();
        jdbc.sql("DELETE FROM stop_on_direction WHERE line_id LIKE 'prop-%'").update();
        jdbc.sql("DELETE FROM network_direction WHERE line_id LIKE 'prop-%'").update();
        jdbc.sql("DELETE FROM network_line WHERE id LIKE 'prop-%'").update();
        jdbc.sql("DELETE FROM network_stop WHERE id LIKE 'prop-%' OR id LIKE 'stop-prop-%'").update();
    }

    private java.util.List<String> sequence(String lineId, String directionId) {
        return jdbc.sql("""
                        SELECT stop_id FROM stop_on_direction WHERE line_id = :lineId AND direction_id = :directionId
                        ORDER BY position
                        """)
                .param("lineId", lineId).param("directionId", directionId).query(String.class).list();
    }

    private String timeAt(String tripId, String stopId) {
        return jdbc.sql("SELECT local_time FROM scheduled_stop_time WHERE trip_id = :trip AND stop_id = :stop")
                .param("trip", tripId).param("stop", stopId).query(java.time.LocalTime.class).single().toString();
    }

    private static MockHttpServletRequestBuilder putPropStops(String lineId, String directionId, String body) {
        return put(PROP_STOPS_URL, lineId, directionId).contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private static MockHttpServletRequestBuilder previewPropStops(String lineId, String directionId, String body) {
        return org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                .post(PREVIEW_URL, lineId, directionId).contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private static final String SWAP_S2_S3 = stops("prop-s1", "prop-s3", "prop-s2", "prop-s4");

    @Test
    void thePreviewListsEveryDirectionTheSwapChangesAndTheTripsThatNeedTimesWithoutWriting() throws Exception {
        seedPropagationNetwork();
        mockMvc.perform(asStaff(previewPropStops("prop-a", "out", SWAP_S2_S3)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.changes.length()").value(4))
                .andExpect(jsonPath("$.changes[0].lineId").value("prop-a"))
                .andExpect(jsonPath("$.changes[0].directionId").value("out"))
                .andExpect(jsonPath("$.changes[0].propagated").value(false))
                .andExpect(jsonPath("$.changes[0].before[1].stopId").value("prop-s2"))
                .andExpect(jsonPath("$.changes[0].after[1].stopId").value("prop-s3"))
                .andExpect(jsonPath("$.changes[?(@.lineId == 'prop-a' && @.directionId == 'ret')].propagated")
                        .value(true))
                .andExpect(jsonPath("$.changes[?(@.lineId == 'prop-b' && @.directionId == 'out')].after[*].stopId")
                        .value(org.hamcrest.Matchers.contains("prop-s5", "prop-s3", "prop-s2")))
                .andExpect(jsonPath("$.changes[?(@.lineId == 'prop-b' && @.directionId == 'ret')].after[*].stopId")
                        .value(org.hamcrest.Matchers.contains("prop-s2", "prop-s3", "prop-s5")))
                .andExpect(jsonPath("$.changes[?(@.lineId == 'prop-a' && @.directionId == 'ret')].after[*].stopId")
                        .value(org.hamcrest.Matchers.contains("prop-s4", "prop-s2", "prop-s3", "prop-s1")))
                .andExpect(jsonPath("$.tripsNeedingTimes.length()").value(4))
                .andExpect(jsonPath("$.tripsNeedingTimes[0].serviceDayType").value("WEEKDAY"))
                .andExpect(jsonPath("$.tripsNeedingTimes[0].stops[0].scheduledTime").isNotEmpty());

        assertThat(sequence("prop-b", "out")).containsExactly("prop-s5", "prop-s2", "prop-s3");
        assertThat(sequence("prop-a", "out")).containsExactly("prop-s1", "prop-s2", "prop-s3", "prop-s4");
    }

    @Test
    void aSwapThatBreaksTimesIsRefusedAndNothingIsWritten() throws Exception {
        seedPropagationNetwork();
        mockMvc.perform(asStaff(putPropStops("prop-a", "out", SWAP_S2_S3)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STOP_TIMES_NOT_INCREASING"));
        assertThat(sequence("prop-a", "out")).containsExactly("prop-s1", "prop-s2", "prop-s3", "prop-s4");
        assertThat(sequence("prop-a", "ret")).containsExactly("prop-s4", "prop-s3", "prop-s2", "prop-s1");
        assertThat(sequence("prop-b", "out")).containsExactly("prop-s5", "prop-s2", "prop-s3");
        assertThat(sequence("prop-b", "ret")).containsExactly("prop-s3", "prop-s2", "prop-s5");
        assertThat(timeAt("prop-b-out-trip", "prop-s2")).isEqualTo("10:05");
    }

    @Test
    void aSwapWithTypedTimesIsAppliedToTheOtherLineAndTheReverseDirectionsInOneSave() throws Exception {
        seedPropagationNetwork();
        // In each trip, the stop that now comes second of the pair gets a later time typed by staff.
        String body = """
                {"stops": [{"stopId": "prop-s1"}, {"stopId": "prop-s3"}, {"stopId": "prop-s2"},
                           {"stopId": "prop-s4"}],
                 "stopTimes": [
                   {"tripId": "prop-a-out-trip", "stopId": "prop-s3", "scheduledTime": "10:04", "dayOffset": 0},
                   {"tripId": "prop-a-ret-trip", "stopId": "prop-s2", "scheduledTime": "10:04", "dayOffset": 0},
                   {"tripId": "prop-b-out-trip", "stopId": "prop-s3", "scheduledTime": "10:04", "dayOffset": 0},
                   {"tripId": "prop-b-ret-trip", "stopId": "prop-s2", "scheduledTime": "09:58", "dayOffset": 0}]}
                """;
        mockMvc.perform(asStaff(previewPropStops("prop-a", "out", body)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tripsNeedingTimes").isEmpty());
        mockMvc.perform(asStaff(putPropStops("prop-a", "out", body)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stops[1].stopId").value("prop-s3"))
                .andExpect(jsonPath("$.changedDirections.length()").value(3));

        assertThat(sequence("prop-a", "out")).containsExactly("prop-s1", "prop-s3", "prop-s2", "prop-s4");
        assertThat(sequence("prop-a", "ret")).containsExactly("prop-s4", "prop-s2", "prop-s3", "prop-s1");
        assertThat(sequence("prop-b", "out")).containsExactly("prop-s5", "prop-s3", "prop-s2");
        assertThat(sequence("prop-b", "ret")).containsExactly("prop-s2", "prop-s3", "prop-s5");
        assertThat(timeAt("prop-b-out-trip", "prop-s3")).isEqualTo("10:04");
        assertThat(timeAt("prop-b-out-trip", "prop-s2")).isEqualTo("10:05");

        mockMvc.perform(get("/api/v2/lines/{lineId}/stops", "prop-b").param("directionId", "out"))
                .andExpect(jsonPath("$.stops[1].stopId").value("prop-s3"));
    }

    @Test
    void removingAStopOfASharedStretchRemovesItFromTheOtherDirectionsAndTheirTimes() throws Exception {
        seedPropagationNetwork();
        mockMvc.perform(asStaff(putPropStops("prop-a", "out", stops("prop-s1", "prop-s3", "prop-s4"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.changedDirections.length()").value(3));
        assertThat(sequence("prop-a", "ret")).containsExactly("prop-s4", "prop-s3", "prop-s1");
        assertThat(sequence("prop-b", "out")).containsExactly("prop-s5", "prop-s3");
        assertThat(sequence("prop-b", "ret")).containsExactly("prop-s3", "prop-s5");
        assertThat(jdbc.sql("SELECT COUNT(*) FROM scheduled_stop_time WHERE stop_id = 'prop-s2'")
                .query(Integer.class).single()).isZero();
        assertThat(timeAt("prop-b-out-trip", "prop-s3")).isEqualTo("10:10");
    }

    @Test
    void stopsOfOneLineAndNewStopsDoNotChangeOtherDirections() throws Exception {
        seedPropagationNetwork();
        // s1 and s4 are only on line A; a new stop is created between s1 and s2.
        mockMvc.perform(asStaff(putPropStops("prop-a", "out", """
                        {"stops": [{"stopId": "prop-s1"}, {"name": "Prop Nova"}, {"stopId": "prop-s2"},
                                   {"stopId": "prop-s3"}, {"stopId": "prop-s4"}]}
                        """)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stops[1].stopId").value("stop-prop-nova"))
                .andExpect(jsonPath("$.changedDirections").isEmpty());
        assertThat(sequence("prop-a", "ret")).containsExactly("prop-s4", "prop-s3", "prop-s2", "prop-s1");
        assertThat(sequence("prop-b", "out")).containsExactly("prop-s5", "prop-s2", "prop-s3");

        // The new stop is listed by the public stops read, between its neighbours.
        mockMvc.perform(get("/api/v2/lines/{lineId}/stops", "prop-a").param("directionId", "out"))
                .andExpect(jsonPath("$.stops[1].name").value("Prop Nova"))
                .andExpect(jsonPath("$.stops[2].stopId").value("prop-s2"));

        // Removing s5 from prop-b/out: s5 is only on line B, so line A is untouched, but s5-s2 is a stretch that
        // prop-b/ret runs backwards, so the removal reaches it (answer of 2026-12-03).
        mockMvc.perform(asStaff(previewPropStops("prop-b", "out", stops("prop-s2", "prop-s3"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.changes.length()").value(2))
                .andExpect(jsonPath("$.changes[0].directionId").value("out"))
                .andExpect(jsonPath("$.changes[1].lineId").value("prop-b"))
                .andExpect(jsonPath("$.changes[1].directionId").value("ret"))
                .andExpect(jsonPath("$.changes[1].after[*].stopId")
                        .value(org.hamcrest.Matchers.contains("prop-s3", "prop-s2")));
    }

    // 2026-12-03, @hramos08: a new stop's times come from the minutes staff give, and it may go into other directions
    // that run straight between the same two stops (the minutes swapped when they run the other way).
    @Test
    void aNewStopGetsTimesFromTheMinutesAndGoesIntoTheOtherDirectionsChosen() throws Exception {
        seedPropagationNetwork();
        mockMvc.perform(asStaff(putPropStops("prop-a", "out", """
                        {"stops": [{"stopId": "prop-s1"}, {"stopId": "prop-s2"},
                                   {"name": "Prop Meio", "minutesFromPrevious": 2, "minutesToNext": 4,
                                    "alsoIn": [{"lineId": "prop-a", "directionId": "ret"},
                                               {"lineId": "prop-b", "directionId": "out"}]},
                                   {"stopId": "prop-s3"}, {"stopId": "prop-s4"}]}
                        """)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stops[2].stopId").value("stop-prop-meio"))
                .andExpect(jsonPath("$.changedDirections.length()").value(2));

        assertThat(sequence("prop-a", "out")).containsExactly("prop-s1", "prop-s2", "stop-prop-meio", "prop-s3",
                "prop-s4");
        assertThat(sequence("prop-a", "ret")).containsExactly("prop-s4", "prop-s3", "stop-prop-meio", "prop-s2",
                "prop-s1");
        assertThat(sequence("prop-b", "out")).containsExactly("prop-s5", "prop-s2", "stop-prop-meio", "prop-s3");
        assertThat(sequence("prop-b", "ret")).containsExactly("prop-s3", "prop-s2", "prop-s5");

        // Two minutes after s2, and s3 one minute later than before (2 + 4 instead of 5); s4 follows.
        assertThat(timeAt("prop-a-out-trip", "stop-prop-meio")).isEqualTo("10:07");
        assertThat(timeAt("prop-a-out-trip", "prop-s3")).isEqualTo("10:11");
        assertThat(timeAt("prop-a-out-trip", "prop-s4")).isEqualTo("10:16");
        // The other way round: four minutes after s3, two minutes to s2.
        assertThat(timeAt("prop-a-ret-trip", "stop-prop-meio")).isEqualTo("10:09");
        assertThat(timeAt("prop-a-ret-trip", "prop-s2")).isEqualTo("10:11");
        assertThat(timeAt("prop-a-ret-trip", "prop-s1")).isEqualTo("10:16");
        assertThat(timeAt("prop-b-out-trip", "stop-prop-meio")).isEqualTo("10:07");
        assertThat(timeAt("prop-b-out-trip", "prop-s3")).isEqualTo("10:11");
        assertThat(timeAt("prop-b-ret-trip", "prop-s5")).isEqualTo("10:10");
    }

    @Test
    void aNewFirstStopIsEarlierByTheMinutesToTheNextStop() throws Exception {
        seedPropagationNetwork();
        mockMvc.perform(asStaff(putPropStops("prop-a", "out", """
                        {"stops": [{"name": "Prop Inicio", "minutesToNext": 5}, {"stopId": "prop-s1"},
                                   {"stopId": "prop-s2"}, {"stopId": "prop-s3"}, {"stopId": "prop-s4"}]}
                        """)))
                .andExpect(status().isOk());
        assertThat(timeAt("prop-a-out-trip", "stop-prop-inicio")).isEqualTo("09:55");
        assertThat(timeAt("prop-a-out-trip", "prop-s1")).isEqualTo("10:00");
    }

    @Test
    void anotherDirectionMustRunBetweenTheSameStopsAndNothingIsWrittenOtherwise() throws Exception {
        seedPropagationNetwork();
        mockMvc.perform(asStaff(putPropStops("prop-a", "out", """
                        {"stops": [{"stopId": "prop-s1"}, {"stopId": "prop-s2"}, {"stopId": "prop-s3"},
                                   {"name": "Prop Fora", "minutesFromPrevious": 2, "minutesToNext": 2,
                                    "alsoIn": [{"lineId": "prop-b", "directionId": "out"}]},
                                   {"stopId": "prop-s4"}]}
                        """)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("stops[3].alsoIn"));
        assertThat(sequence("prop-a", "out")).containsExactly("prop-s1", "prop-s2", "prop-s3", "prop-s4");

        // Minutes are for a stop the direction does not have yet, and both are needed between two stops.
        mockMvc.perform(asStaff(putPropStops("prop-a", "out", """
                        {"stops": [{"stopId": "prop-s1", "minutesToNext": 3}, {"stopId": "prop-s2"},
                                   {"stopId": "prop-s3"}, {"stopId": "prop-s4"}]}
                        """)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(asStaff(putPropStops("prop-a", "out", """
                        {"stops": [{"stopId": "prop-s1"}, {"name": "Prop Meio", "minutesFromPrevious": 2},
                                   {"stopId": "prop-s2"}, {"stopId": "prop-s3"}, {"stopId": "prop-s4"}]}
                        """)))
                .andExpect(status().isBadRequest());
        // A first stop that would leave before the start of the service day.
        mockMvc.perform(asStaff(putPropStops("prop-a", "out", """
                        {"stops": [{"name": "Prop Cedo", "minutesToNext": 700}, {"stopId": "prop-s1"},
                                   {"stopId": "prop-s2"}, {"stopId": "prop-s3"}, {"stopId": "prop-s4"}]}
                        """)))
                .andExpect(status().isBadRequest());
        assertThat(sequence("prop-a", "out")).containsExactly("prop-s1", "prop-s2", "prop-s3", "prop-s4");
    }

    @Test
    void thePreviewShowsTheOtherDirectionsAStopIsAddedTo() throws Exception {
        seedPropagationNetwork();
        mockMvc.perform(asStaff(previewPropStops("prop-a", "out", """
                        {"stops": [{"stopId": "prop-s1"}, {"stopId": "prop-s2"},
                                   {"name": "Prop Meio", "minutesFromPrevious": 2, "minutesToNext": 4,
                                    "alsoIn": [{"lineId": "prop-b", "directionId": "ret"}]},
                                   {"stopId": "prop-s3"}, {"stopId": "prop-s4"}]}
                        """)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.changes.length()").value(2))
                .andExpect(jsonPath("$.changes[1].lineId").value("prop-b"))
                .andExpect(jsonPath("$.changes[1].directionId").value("ret"))
                .andExpect(jsonPath("$.changes[1].after[1].name").value("Prop Meio"))
                .andExpect(jsonPath("$.tripsNeedingTimes").isEmpty());
        assertThat(sequence("prop-b", "ret")).containsExactly("prop-s3", "prop-s2", "prop-s5");
    }

    @Test
    void thePreviewNamesANewStopWithoutCreatingIt() throws Exception {
        seedPropagationNetwork();
        mockMvc.perform(asStaff(previewPropStops("prop-a", "out", """
                        {"stops": [{"stopId": "prop-s1"}, {"name": "Prop Nova"}, {"stopId": "prop-s2"},
                                   {"stopId": "prop-s3"}, {"stopId": "prop-s4"}]}
                        """)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.changes.length()").value(1))
                .andExpect(jsonPath("$.changes[0].after[1].stopId").doesNotExist())
                .andExpect(jsonPath("$.changes[0].after[1].name").value("Prop Nova"))
                .andExpect(jsonPath("$.changes[0].after[2].name").value("P2"))
                .andExpect(jsonPath("$.tripsNeedingTimes").isEmpty());
        assertThat(jdbc.sql("SELECT COUNT(*) FROM network_stop WHERE id LIKE 'stop-prop-%'")
                .query(Integer.class).single()).isZero();
    }

    @Test
    void typedTimesMustNameAStopTimeOfAChangedDirection() throws Exception {
        seedPropagationNetwork();
        mockMvc.perform(asStaff(putPropStops("prop-a", "out", """
                        {"stops": [{"stopId": "prop-s1"}, {"stopId": "prop-s2"}, {"stopId": "prop-s3"},
                                   {"stopId": "prop-s4"}],
                         "stopTimes": [{"tripId": "no-such-trip", "stopId": "prop-s2", "scheduledTime": "10:00",
                                        "dayOffset": 0}]}
                        """)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void onlyStaffMayPreviewAStopSequenceChange() throws Exception {
        seedPropagationNetwork();
        mockMvc.perform(previewPropStops("prop-a", "out", SWAP_S2_S3))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
        mockMvc.perform(previewPropStops("prop-a", "out", SWAP_S2_S3)
                        .header("Authorization", "Bearer " + TestKeys.token("PASSENGER")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mockMvc.perform(putPropStops("prop-a", "out", SWAP_S2_S3)
                        .header("Authorization", "Bearer " + TestKeys.token("PASSENGER")))
                .andExpect(status().isForbidden());
        assertThat(sequence("prop-a", "out")).containsExactly("prop-s1", "prop-s2", "prop-s3", "prop-s4");
    }

    @Test
    void stopSequenceChangesDoNotCreateTimetableVersions() throws Exception {
        // Q-06: only the timetable operation creates versions, and only from a later service day.
        seedPropagationNetwork();
        mockMvc.perform(asStaff(putPropStops("prop-a", "out", stops("prop-s1", "prop-s3", "prop-s4"))))
                .andExpect(status().isOk());
        assertThat(jdbc.sql("SELECT COUNT(*) FROM timetable_version WHERE line_id LIKE 'prop-%'")
                .query(Integer.class).single()).isEqualTo(4);
    }

    private static String stops(String... stopIds) {
        return java.util.Arrays.stream(stopIds)
                .map(stopId -> "{\"stopId\": \"" + stopId + "\"}")
                .collect(java.util.stream.Collectors.joining(", ", "{\"stops\": [", "]}"));
    }

    private static MockHttpServletRequestBuilder asStaff(MockHttpServletRequestBuilder request) {
        return request.header("Authorization", "Bearer " + TestKeys.token("STAFF"));
    }

    private static MockHttpServletRequestBuilder putTimetable(String serviceDayType, String body) {
        return put(TIMETABLE_URL, LINE_ID, DIRECTION_ID, serviceDayType)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body);
    }

    private static MockHttpServletRequestBuilder putStops(String body) {
        return put(STOPS_URL, LINE_ID, DIRECTION_ID).contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private static String timetableBody(LocalDate effectiveFrom, String originTime, String destinationTime) {
        return """
                {"effectiveFrom": "%s", "source": %s, "trips": [{"stops": [
                    {"stopId": "stop-republica", "scheduledTime": "%s", "dayOffset": 0},
                    {"stopId": "stop-serpins", "scheduledTime": "%s", "dayOffset": 0}]}]}
                """.formatted(effectiveFrom, source(), originTime, destinationTime);
    }

    private static String source() {
        return """
                {"documentName": "Synthetic staff timetable (not official)",
                 "url": "https://example.test/staff-timetable",
                 "documentCreatedAt": "2026-11-28T08:00:00Z",
                 "retrievedAt": "2026-12-01T09:00:00Z"}
                """;
    }

    private int versionCount() {
        return jdbc.sql("""
                        SELECT COUNT(*) FROM timetable_version
                        WHERE line_id = :lineId AND direction_id = :directionId
                        """)
                .param("lineId", LINE_ID).param("directionId", DIRECTION_ID)
                .query(Integer.class).single();
    }

    private static LocalDate today() {
        return LocalDate.now(NETWORK_ZONE);
    }
}
