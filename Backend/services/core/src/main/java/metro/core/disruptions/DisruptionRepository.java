package metro.core.disruptions;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Data access for the disruption tables of schema core (data-model.md). Nothing is deleted (TD-06). */
@Repository
class DisruptionRepository {

    private static final String SELECT = """
            SELECT disruption.*, author.name AS author_name, closer.name AS closer_name
            FROM disruption
            JOIN account author ON author.id = disruption.created_by
            LEFT JOIN account closer ON closer.id = disruption.closed_by
            """;

    private static final String NEWEST_FIRST = "ORDER BY disruption.created_at DESC, disruption.id";

    private final JdbcClient jdbc;

    DisruptionRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    boolean lineExists(String lineId) {
        return exists("SELECT COUNT(*) FROM network_line WHERE id = :id", lineId);
    }

    boolean stopExists(String stopId) {
        return exists("SELECT COUNT(*) FROM network_stop WHERE id = :id", stopId);
    }

    boolean tripExists(String tripId) {
        return exists("SELECT COUNT(*) FROM scheduled_trip WHERE trip_id = :id", tripId);
    }

    /** Stops of a line, in any direction. */
    Set<String> stopsOfLine(String lineId) {
        return new HashSet<>(jdbc.sql("""
                        SELECT stop_id FROM stop_on_direction WHERE line_id = :id
                        UNION
                        SELECT stop_id FROM stop_on_line WHERE line_id = :id
                        """).param("id", lineId).query(String.class).list());
    }

    /** False when a committed request of this account already has this key. */
    boolean claim(UUID accountId, UUID requestId) {
        return jdbc.sql("""
                        INSERT INTO disruption_request (account_id, request_id) VALUES (:accountId, :requestId)
                        ON CONFLICT DO NOTHING
                        """)
                .param("accountId", accountId).param("requestId", requestId).update() == 1;
    }

    void setRequest(UUID accountId, UUID requestId, UUID disruptionId) {
        jdbc.sql("""
                        UPDATE disruption_request SET disruption_id = :disruptionId
                        WHERE account_id = :accountId AND request_id = :requestId
                        """)
                .param("disruptionId", disruptionId)
                .param("accountId", accountId).param("requestId", requestId).update();
    }

    Optional<Disruption> findByRequest(UUID accountId, UUID requestId) {
        return jdbc.sql("""
                        SELECT disruption_id FROM disruption_request
                        WHERE account_id = :accountId AND request_id = :requestId
                        """)
                .param("accountId", accountId).param("requestId", requestId)
                .query(UUID.class).optional().flatMap(this::find);
    }

    void insert(UUID id, NewDisruption request, String lineId, Instant start, Instant end, UUID author, Instant now) {
        jdbc.sql("""
                        INSERT INTO disruption (id, type, scope, line_id, trip_id, service_date, stop_id, local_start,
                            local_end, period_start, period_end, delay_minutes, notice, created_by, created_at)
                        VALUES (:id, :type, :scope, :lineId, :tripId, :serviceDate, :stopId, :localStart,
                            :localEnd, :start, :end, :delay, :notice, :author, :now)
                        """)
                .param("id", id)
                .param("type", request.type().name())
                .param("scope", request.scope().name())
                .param("lineId", lineId)
                .param("tripId", request.tripId())
                .param("serviceDate", request.serviceDate(), java.sql.Types.DATE)
                .param("stopId", request.stopId())
                .param("localStart", request.periodStart(), java.sql.Types.TIMESTAMP)
                .param("localEnd", request.periodEnd(), java.sql.Types.TIMESTAMP)
                .param("start", utc(start))
                .param("end", utc(end))
                .param("delay", request.delayMinutes(), java.sql.Types.INTEGER)
                .param("notice", request.notice())
                .param("author", author)
                .param("now", utc(now))
                .update();
        for (String stopId : request.affectedStopIds()) {
            jdbc.sql("INSERT INTO disruption_stop (disruption_id, stop_id) VALUES (:id, :stopId)")
                    .param("id", id).param("stopId", stopId).update();
        }
    }

    /** Closes it if it is not closed and has not ended; false when nothing changed. */
    boolean close(UUID id, UUID closer, Instant now) {
        return jdbc.sql("""
                        UPDATE disruption SET closed_by = :closer, closed_at = :now
                        WHERE id = :id AND closed_at IS NULL AND period_end > :now
                        """)
                .param("id", id).param("closer", closer).param("now", utc(now))
                .update() == 1;
    }

    Optional<Disruption> find(UUID id) {
        List<String> stops = jdbc.sql("SELECT stop_id FROM disruption_stop WHERE disruption_id = :id ORDER BY stop_id")
                .param("id", id).query(String.class).list();
        return jdbc.sql(SELECT + "WHERE disruption.id = :id").param("id", id)
                .query((row, n) -> map(row, Map.of(id, stops)))
                .optional();
    }

    /** All, newest first. */
    List<Disruption> all() {
        return read(jdbc.sql(SELECT + NEWEST_FIRST),
                jdbc.sql("SELECT disruption_id, stop_id FROM disruption_stop ORDER BY disruption_id, stop_id"));
    }

    /**
     * Those whose period overlaps [start, end), or that were created or closed in it, newest first (011 FR-006).
     */
    List<Disruption> inPeriod(Instant start, Instant end) {
        return read(jdbc.sql(SELECT + """
                        WHERE (disruption.period_start < :end AND disruption.period_end > :start)
                           OR (disruption.created_at >= :start AND disruption.created_at < :end)
                           OR (disruption.closed_at >= :start AND disruption.closed_at < :end)
                        """ + NEWEST_FIRST).param("start", utc(start)).param("end", utc(end)),
                jdbc.sql("SELECT disruption_id, stop_id FROM disruption_stop ORDER BY disruption_id, stop_id"));
    }

    /** Those not closed whose period ends after this instant, newest first. */
    List<Disruption> openAfter(Instant instant) {
        // The stops are not filtered by closure: one that commits between the two queries would take them away.
        return read(jdbc.sql(SELECT + "WHERE disruption.closed_at IS NULL AND disruption.period_end > :after\n"
                        + NEWEST_FIRST).param("after", utc(instant)),
                jdbc.sql("""
                        SELECT disruption_stop.disruption_id, disruption_stop.stop_id
                        FROM disruption_stop JOIN disruption ON disruption.id = disruption_stop.disruption_id
                        WHERE disruption.period_end > :after
                        ORDER BY disruption_stop.disruption_id, disruption_stop.stop_id
                        """).param("after", utc(instant)));
    }

    /** A disruption and its stops are written together and the stops never change (P-07). */
    private static List<Disruption> read(JdbcClient.StatementSpec disruptions, JdbcClient.StatementSpec ofStops) {
        Map<UUID, List<String>> stops = new HashMap<>();
        List<Disruption> found = disruptions
                .query((row, n) -> {
                    UUID id = row.getObject("id", UUID.class);
                    stops.put(id, new ArrayList<>());
                    return map(row, stops);
                })
                .list();
        ofStops.query(row -> {
            List<String> known = stops.get(row.getObject("disruption_id", UUID.class));
            if (known != null) {
                known.add(row.getString("stop_id"));
            }
        });
        return found;
    }

    private boolean exists(String sql, String id) {
        return jdbc.sql(sql).param("id", id).query(Integer.class).single() > 0;
    }

    private static Disruption map(ResultSet row, Map<UUID, List<String>> stops) throws SQLException {
        UUID id = row.getObject("id", UUID.class);
        return new Disruption(id,
                DisruptionType.valueOf(row.getString("type")),
                DisruptionScope.valueOf(row.getString("scope")),
                row.getString("line_id"),
                row.getString("trip_id"),
                row.getObject("service_date", LocalDate.class),
                row.getString("stop_id"),
                row.getObject("local_start", LocalDateTime.class),
                row.getObject("local_end", LocalDateTime.class),
                instant(row, "period_start"),
                instant(row, "period_end"),
                row.getObject("delay_minutes", Integer.class),
                stops.get(id),
                row.getString("notice"),
                row.getString("author_name"),
                instant(row, "created_at"),
                row.getString("closer_name"),
                instant(row, "closed_at"));
    }

    private static Instant instant(ResultSet row, String column) throws SQLException {
        OffsetDateTime time = row.getObject(column, OffsetDateTime.class);
        return time == null ? null : time.toInstant();
    }

    private static OffsetDateTime utc(Instant instant) {
        return OffsetDateTime.ofInstant(instant, ZoneOffset.UTC);
    }
}
