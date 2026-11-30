package metro.core.orderedstops;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

class StopOnLineMigrationTest {
    @Test
    void allowsOneStopToBelongToDifferentLinesAtDifferentPositions() throws Exception {
        String url = migrateFreshSchema();

        try (Connection connection = DriverManager.getConnection(url, "sa", "")) {
            insertLine(connection, "migration-line-1");
            insertLine(connection, "migration-line-2");
            insertStop(connection, "migration-stop-a");
            insertStop(connection, "migration-stop-b");
            insertAssociation(connection, "migration-line-1", 1, "migration-stop-a");
            insertAssociation(connection, "migration-line-1", 2, "migration-stop-b");
            insertAssociation(connection, "migration-line-2", 1, "migration-stop-b");

            assertEquals(2, countAssociations(connection, "migration-line-1"));
            assertEquals(1, countAssociations(connection, "migration-line-2"));
        }
    }

    @Test
    void rejectsDuplicatePositionWithinOneLine() throws Exception {
        String url = migrateFreshSchema();

        try (Connection connection = DriverManager.getConnection(url, "sa", "")) {
            insertLine(connection, "migration-line-1");
            insertStop(connection, "migration-stop-a");
            insertStop(connection, "migration-stop-b");
            insertAssociation(connection, "migration-line-1", 1, "migration-stop-a");

            assertThrows(SQLException.class,
                    () -> insertAssociation(connection, "migration-line-1", 1, "migration-stop-b"));
        }
    }

    private static String migrateFreshSchema() {
        String database = "rf02_" + UUID.randomUUID().toString().replace("-", "");
        String url = "jdbc:h2:mem:" + database + ";MODE=PostgreSQL;DB_CLOSE_DELAY=-1";
        Flyway.configure()
                .dataSource(url, "sa", "")
                .locations("classpath:db/migration")
                .load()
                .migrate();
        return url;
    }

    private static void insertLine(Connection connection, String lineId) throws SQLException {
        try (PreparedStatement statement = connection.prepareStatement(
                "INSERT INTO network_line (id, designation) VALUES (?, ?)")) {
            statement.setString(1, lineId);
            statement.setString(2, lineId);
            statement.executeUpdate();
        }
    }

    private static void insertStop(Connection connection, String stopId) throws SQLException {
        try (PreparedStatement statement = connection.prepareStatement(
                "INSERT INTO network_stop (id, name) VALUES (?, ?)")) {
            statement.setString(1, stopId);
            statement.setString(2, stopId);
            statement.executeUpdate();
        }
    }

    private static void insertAssociation(
            Connection connection, String lineId, int position, String stopId)
            throws SQLException {
        try (PreparedStatement statement = connection.prepareStatement(
                "INSERT INTO stop_on_line (line_id, position, stop_id) VALUES (?, ?, ?)")) {
            statement.setString(1, lineId);
            statement.setInt(2, position);
            statement.setString(3, stopId);
            statement.executeUpdate();
        }
    }

    private static int countAssociations(Connection connection, String lineId) throws SQLException {
        try (PreparedStatement statement = connection.prepareStatement(
                "SELECT COUNT(*) FROM stop_on_line WHERE line_id = ?")) {
            statement.setString(1, lineId);
            try (var resultSet = statement.executeQuery()) {
                resultSet.next();
                return resultSet.getInt(1);
            }
        }
    }
}
