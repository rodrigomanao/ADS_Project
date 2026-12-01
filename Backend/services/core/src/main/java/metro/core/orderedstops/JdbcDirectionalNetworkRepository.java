package metro.core.orderedstops;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** JDBC access to direction-specific line and stop data owned by core. */
@Repository
public class JdbcDirectionalNetworkRepository implements DirectionalNetworkRepository {

    private final JdbcClient jdbc;

    public JdbcDirectionalNetworkRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<DirectionalNetworkLine> findAllLinesWithDirections() {
        List<DirectionRow> rows = jdbc.sql("""
                        SELECT network_line.id AS line_id, network_line.designation,
                               network_direction.direction_id, network_direction.origin_label,
                               network_direction.destination_label
                        FROM network_line
                        LEFT JOIN network_direction ON network_direction.line_id = network_line.id
                        ORDER BY network_line.id, network_direction.direction_id
                        """)
                .query(JdbcDirectionalNetworkRepository::mapDirectionRow)
                .list();

        Map<String, LineBuilder> lines = new LinkedHashMap<>();
        for (DirectionRow row : rows) {
            LineBuilder line = lines.computeIfAbsent(
                    row.lineId(), ignored -> new LineBuilder(row.lineId(), row.designation()));
            if (row.directionId() != null) {
                line.directions().add(new NetworkDirection(
                        row.directionId(), row.originLabel(), row.destinationLabel()));
            }
        }
        return lines.values().stream()
                .map(line -> new DirectionalNetworkLine(line.id(), line.designation(), List.copyOf(line.directions())))
                .toList();
    }

    @Override
    public boolean existsLine(String lineId) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM network_line WHERE id = :lineId)")
                .param("lineId", lineId)
                .query(Boolean.class)
                .single();
    }

    @Override
    public boolean existsDirection(String lineId, String directionId) {
        return jdbc.sql("""
                        SELECT EXISTS (
                            SELECT 1 FROM network_direction
                            WHERE line_id = :lineId AND direction_id = :directionId
                        )
                        """)
                .param("lineId", lineId)
                .param("directionId", directionId)
                .query(Boolean.class)
                .single();
    }

    @Override
    public List<StopOnDirection> findStops(String lineId, String directionId) {
        return jdbc.sql("""
                        SELECT network_stop.id AS stop_id, network_stop.name AS stop_name,
                               stop_on_direction.position
                        FROM stop_on_direction
                        JOIN network_stop ON network_stop.id = stop_on_direction.stop_id
                        WHERE stop_on_direction.line_id = :lineId
                          AND stop_on_direction.direction_id = :directionId
                        ORDER BY stop_on_direction.position
                        """)
                .param("lineId", lineId)
                .param("directionId", directionId)
                .query(JdbcDirectionalNetworkRepository::mapStop)
                .list();
    }

    private static DirectionRow mapDirectionRow(ResultSet row, int rowNumber) throws SQLException {
        return new DirectionRow(
                row.getString("line_id"),
                row.getString("designation"),
                row.getString("direction_id"),
                row.getString("origin_label"),
                row.getString("destination_label"));
    }

    private static StopOnDirection mapStop(ResultSet row, int rowNumber) throws SQLException {
        return new StopOnDirection(row.getString("stop_id"), row.getString("stop_name"), row.getInt("position"));
    }

    private record DirectionRow(
            String lineId, String designation, String directionId, String originLabel, String destinationLabel) {
    }

    private static final class LineBuilder {
        private final String id;
        private final String designation;
        private final List<NetworkDirection> directions = new ArrayList<>();

        private LineBuilder(String id, String designation) {
            this.id = id;
            this.designation = designation;
        }

        private String id() {
            return id;
        }

        private String designation() {
            return designation;
        }

        private List<NetworkDirection> directions() {
            return directions;
        }
    }
}
