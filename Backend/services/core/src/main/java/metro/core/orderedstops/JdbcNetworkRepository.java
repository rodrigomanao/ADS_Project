package metro.core.orderedstops;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** JDBC access to the network tables owned by core. */
@Repository
public class JdbcNetworkRepository implements NetworkRepository {

    private final JdbcClient jdbc;

    public JdbcNetworkRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<NetworkLine> findAllLines() {
        return jdbc.sql("SELECT id, designation FROM network_line ORDER BY id")
                .query(JdbcNetworkRepository::mapLine)
                .list();
    }

    @Override
    public boolean existsLine(String lineId) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM network_line WHERE id = :lineId)")
                .param("lineId", lineId)
                .query(Boolean.class)
                .single();
    }

    @Override
    public List<StopOnLine> findByLineId(String lineId) {
        return jdbc.sql("SELECT network_stop.id AS stop_id, network_stop.name AS stop_name, "
                        + "stop_on_line.position "
                        + "FROM stop_on_line JOIN network_stop ON network_stop.id = stop_on_line.stop_id "
                        + "WHERE stop_on_line.line_id = :lineId ORDER BY stop_on_line.position")
                .param("lineId", lineId)
                .query(JdbcNetworkRepository::mapStop)
                .list();
    }

    private static NetworkLine mapLine(ResultSet row, int rowNumber) throws SQLException {
        return new NetworkLine(row.getString("id"), row.getString("designation"));
    }

    private static StopOnLine mapStop(ResultSet row, int rowNumber) throws SQLException {
        return new StopOnLine(row.getString("stop_id"), row.getString("stop_name"), row.getInt("position"));
    }
}
