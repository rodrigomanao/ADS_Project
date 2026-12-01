package metro.core.timetable;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.UUID;
import javax.sql.DataSource;
import metro.core.PostgresTestSupport;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.junit.jupiter.api.Test;

class TimetableMigrationTest {

    @Test
    void migratedSchemaStoresDirectionBoundTripsAndStopTimes() throws Exception {
        DataSource dataSource = PostgresTestSupport.migratedDatabase();
        try (Connection connection = dataSource.getConnection()) {
            insertDirection(connection);
            insertDirectionStop(connection, 1, "stop-republica");
            insertDirectionStop(connection, 2, "stop-serpins");
            insertTimetableVersion(connection);
            insertTrip(connection);
            insertStopTime(connection, 1, "stop-republica", "23:50:00", 0);
            insertStopTime(connection, 2, "stop-serpins", "00:10:00", 1);

            assertThrows(SQLException.class,
                    () -> insertStopTime(connection, 3, "stop-serpins", "00:15:00", 1));
        }
    }

    @Test
    void forwardMigrationReplacesTheLegacyDemoStopsWithMetroMondegoNetwork() throws Exception {
        DataSource dataSource = PostgresTestSupport.legacySeedDatabase();
        try (Connection connection = dataSource.getConnection()) {
            ScriptUtils.executeSqlScript(connection,
                    new ClassPathResource("db/migration/V4__directional_network_and_timetables.sql"));
            ScriptUtils.executeSqlScript(connection,
                    new ClassPathResource("db/migration/V5__reconcile_legacy_network_seed.sql"));

            assertEquals("República – Serpins", stringValue(connection,
                    "SELECT designation FROM network_line WHERE id = 'line-1'"));
            assertEquals("Coimbra-B – Serpins", stringValue(connection,
                    "SELECT designation FROM network_line WHERE id = 'line-2'"));
            assertEquals("Coimbra-B – República", stringValue(connection,
                    "SELECT designation FROM network_line WHERE id = 'line-3'"));
            assertEquals(31, intValue(connection,
                    "SELECT COUNT(*) FROM stop_on_line WHERE line_id = 'line-1'"));
            assertEquals("stop-serpins", stringValue(connection,
                    "SELECT stop_id FROM stop_on_line WHERE line_id = 'line-1' AND position = 31"));
            assertEquals(32, intValue(connection,
                    "SELECT COUNT(*) FROM stop_on_line WHERE line_id = 'line-2'"));
            assertEquals(9, intValue(connection,
                    "SELECT COUNT(*) FROM stop_on_line WHERE line_id = 'line-3'"));
            assertEquals(0, intValue(connection,
                    "SELECT COUNT(*) FROM network_stop "
                            + "WHERE id IN ('stop-central', 'stop-museum', 'stop-university', 'stop-harbour')"));
        }
    }

    private static String stringValue(Connection connection, String sql) throws SQLException {
        try (var statement = connection.createStatement();
                ResultSet result = statement.executeQuery(sql)) {
            assertTrue(result.next());
            return result.getString(1);
        }
    }

    private static int intValue(Connection connection, String sql) throws SQLException {
        try (var statement = connection.createStatement();
                ResultSet result = statement.executeQuery(sql)) {
            assertTrue(result.next());
            return result.getInt(1);
        }
    }

    private static void insertDirection(Connection connection) throws SQLException {
        try (var statement = connection.prepareStatement(
                "INSERT INTO network_direction (line_id, direction_id, origin_label, destination_label) "
                        + "VALUES ('line-1', 'test-direction', 'República', 'Serpins')")) {
            statement.executeUpdate();
        }
    }

    private static void insertDirectionStop(Connection connection, int position, String stopId) throws SQLException {
        try (var statement = connection.prepareStatement(
                "INSERT INTO stop_on_direction (line_id, direction_id, position, stop_id) "
                        + "VALUES ('line-1', 'test-direction', ?, ?)")) {
            statement.setInt(1, position);
            statement.setString(2, stopId);
            statement.executeUpdate();
        }
    }

    private static void insertTimetableVersion(Connection connection) throws SQLException {
        try (var statement = connection.prepareStatement(
                "INSERT INTO timetable_version (timetable_version_id, line_id, direction_id, service_day_type, "
                        + "source_url, source_document_name, source_document_created_at, retrieved_at, effective_from) "
                        + "VALUES (?, 'line-1', 'test-direction', 'WEEKDAY', 'https://example.test/timetable', "
                        + "'test timetable', ?, ?, DATE '2000-01-01')")) {
            statement.setString(1, "version-" + UUID.randomUUID());
            statement.setObject(2, OffsetDateTime.parse("2026-11-16T00:00:00Z"));
            statement.setObject(3, OffsetDateTime.parse("2026-11-30T00:00:00Z"));
            statement.executeUpdate();
        }
    }

    private static void insertTrip(Connection connection) throws SQLException {
        try (var statement = connection.prepareStatement(
                "INSERT INTO scheduled_trip (trip_id, timetable_version_id, line_id, direction_id, sequence) "
                        + "SELECT 'test-trip', timetable_version_id, line_id, direction_id, 1 "
                        + "FROM timetable_version WHERE direction_id = 'test-direction'")) {
            statement.executeUpdate();
        }
    }

    private static void insertStopTime(
            Connection connection, int position, String stopId, String localTime, int dayOffset)
            throws SQLException {
        try (var statement = connection.prepareStatement(
                "INSERT INTO scheduled_stop_time (trip_id, line_id, direction_id, position, stop_id, "
                        + "local_time, day_offset) VALUES ('test-trip', 'line-1', 'test-direction', ?, ?, ?, ?)")) {
            statement.setInt(1, position);
            statement.setString(2, stopId);
            statement.setObject(3, java.time.LocalTime.parse(localTime));
            statement.setInt(4, dayOffset);
            statement.executeUpdate();
        }
    }
}
