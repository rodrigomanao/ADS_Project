package metro.notification.history;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * Counts over the tables of 009 for the staff history (011 FR-007, FR-008; research H-07). No query here selects an
 * account identifier into an answer (C-02). Read only.
 */
@Repository
class HistoryRepository {

    /** A processed disruption or timetable change and how many were told of it. */
    record Change(UUID changeId, String kind, Instant processedAt, JsonNode summary, int notified, int read) {
    }

    /** Creations and cancellations of subscriptions on one Lisbon day. */
    record Day(LocalDate date, int created, int cancelled) {
    }

    private final JdbcClient jdbc;
    private final JsonMapper json;

    HistoryRepository(JdbcClient jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    /** Those processed in [start, end), newest first, older than the cursor when given. */
    List<Change> changes(Instant start, Instant end, Cursor before, int limit) {
        return jdbc.sql("""
                        SELECT p.change_id, p.processed_at,
                            CASE WHEN EXISTS (SELECT 1 FROM schedule_change s WHERE s.change_id = p.change_id)
                                THEN 'SCHEDULE' ELSE 'DISRUPTION' END AS kind,
                            (SELECT n.content::text FROM notification n WHERE n.change_id = p.change_id
                                ORDER BY n.id LIMIT 1) AS summary,
                            (SELECT count(*) FROM notification n WHERE n.change_id = p.change_id) AS notified,
                            (SELECT count(*) FROM notification n WHERE n.change_id = p.change_id
                                AND n.read_at IS NOT NULL) AS read
                        FROM processed_change p
                        WHERE p.processed_at >= :start AND p.processed_at < :end
                            AND (CAST(:beforeAt AS timestamptz) IS NULL OR p.processed_at < :beforeAt
                                OR (p.processed_at = :beforeAt AND p.change_id < :beforeId))
                        ORDER BY p.processed_at DESC, p.change_id DESC
                        LIMIT :limit
                        """)
                .param("start", utc(start))
                .param("end", utc(end))
                .param("beforeAt", before == null ? null : utc(before.at()), Types.TIMESTAMP_WITH_TIMEZONE)
                .param("beforeId", before == null ? new UUID(0, 0) : before.id())
                .param("limit", limit)
                .query(this::change).list();
    }

    /** Subscriptions to a target that are not cancelled now. */
    int active(String kind, String targetId) {
        return count("cancelled_at IS NULL", kind, targetId);
    }

    /** Subscriptions to a target that were cancelled, at any time. */
    int cancelled(String kind, String targetId) {
        return count("cancelled_at IS NOT NULL", kind, targetId);
    }

    /** Per Lisbon day of the period, how many subscriptions to the target were created and cancelled. */
    List<Day> days(String kind, String targetId, LocalDate from, LocalDate to) {
        return jdbc.sql("""
                        SELECT d.day::date AS day,
                            (SELECT count(*) FROM subscription s WHERE s.kind = :kind AND s.target_id = :target
                                AND (s.created_at AT TIME ZONE 'Europe/Lisbon')::date = d.day::date) AS created,
                            (SELECT count(*) FROM subscription s WHERE s.kind = :kind AND s.target_id = :target
                                AND (s.cancelled_at AT TIME ZONE 'Europe/Lisbon')::date = d.day::date) AS cancelled
                        FROM generate_series(CAST(:from AS date), CAST(:to AS date), interval '1 day') AS d(day)
                        ORDER BY d.day
                        """)
                .param("kind", kind)
                .param("target", targetId)
                .param("from", from)
                .param("to", to)
                .query((row, n) -> new Day(row.getObject("day", LocalDate.class), row.getInt("created"),
                        row.getInt("cancelled")))
                .list();
    }

    private int count(String condition, String kind, String targetId) {
        return jdbc.sql("SELECT count(*) FROM subscription WHERE kind = :kind AND target_id = :target AND "
                        + condition)
                .param("kind", kind).param("target", targetId)
                .query(Integer.class).single();
    }

    /** The content of one notification, without {@code because}, which is about that passenger's subscriptions. */
    private Change change(ResultSet row, int n) throws SQLException {
        String content = row.getString("summary");
        JsonNode summary = null;
        if (content != null) {
            JsonNode node = json.readTree(content);
            if (node instanceof ObjectNode object) {
                object.remove("because");
            }
            summary = node;
        }
        return new Change(row.getObject("change_id", UUID.class), row.getString("kind"),
                row.getObject("processed_at", OffsetDateTime.class).toInstant(), summary, row.getInt("notified"),
                row.getInt("read"));
    }

    private static OffsetDateTime utc(Instant instant) {
        return OffsetDateTime.ofInstant(instant, ZoneOffset.UTC);
    }
}
