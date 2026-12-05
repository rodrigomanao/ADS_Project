package metro.notification.inbox;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import metro.notification.inbox.Matching.Followed;
import metro.notification.network.TargetCopy;
import metro.notification.network.TargetKind;
import metro.notification.subscriptions.ChangeType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.json.JsonMapper;

/** The tables of what was processed and notified, and who may be concerned (data-model.md). */
@Repository
class InboxRepository {

    private record Follower(UUID accountId, Followed followed) {
    }

    private final JdbcClient jdbc;
    private final JsonMapper json;

    InboxRepository(JdbcClient jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    /** True for the first one to process the change; waits for another that is still processing it. */
    boolean claim(UUID changeId, UUID eventId, Instant at) {
        return jdbc.sql("""
                        INSERT INTO processed_change (change_id, event_id, processed_at)
                        VALUES (:changeId, :eventId, :at) ON CONFLICT DO NOTHING
                        """)
                .param("changeId", changeId)
                .param("eventId", eventId)
                .param("at", utc(at))
                .update() == 1;
    }

    /**
     * The active subscriptions that name the line or a stop of the disruption, of the passengers who want its type, by
     * account. One query, so each passenger is seen at one moment (P-05).
     */
    Map<UUID, List<Followed>> followers(Disruption disruption) {
        return followers(Stream.ofNullable(disruption.lineId()).toList(), disruption.stopIds(), disruption.type());
    }

    /** The same for a timetable change, which has to be stored before: it ends trips. */
    Map<UUID, List<Followed>> followersOf(ScheduleChange change) {
        return followers(List.of(change.lineId()), List.of(), ChangeType.SCHEDULE);
    }

    private Map<UUID, List<Followed>> followers(List<String> lineIds, List<String> stopIds, ChangeType type) {
        return jdbc.sql("""
                        SELECT account_id, kind, target_id, label, line_ids, stop_ids, trip_ids, copy::text AS copy,
                            ends_on
                        FROM active_subscription s
                        WHERE (line_ids && CAST(:lineIds AS text[]) OR stop_ids && CAST(:stopIds AS text[]))
                            AND NOT EXISTS (SELECT 1 FROM preference p WHERE p.account_id = s.account_id
                                AND p.change_type = :type AND NOT p.enabled)
                        ORDER BY created_at, id
                        """)
                .param("lineIds", lineIds.toArray(String[]::new))
                .param("stopIds", stopIds.toArray(String[]::new))
                .param("type", type.name())
                .query(this::follower).list().stream()
                .collect(Collectors.groupingBy(Follower::accountId, LinkedHashMap::new,
                        Collectors.mapping(Follower::followed, Collectors.toList())));
    }

    void store(ScheduleChange change) {
        jdbc.sql("""
                        INSERT INTO schedule_change (change_id, timetable_version_id, line_id, direction_id,
                            service_day_type, effective_from)
                        VALUES (:id, :version, :line, :direction, :dayType, :effectiveFrom)
                        """)
                .param("id", change.id())
                .param("version", change.timetableVersionId())
                .param("line", change.lineId())
                .param("direction", change.directionId())
                .param("dayType", change.serviceDayType())
                .param("effectiveFrom", change.effectiveFrom())
                .update();
    }

    void add(UUID accountId, UUID changeId, Content content, Instant at) {
        jdbc.sql("""
                        INSERT INTO notification (account_id, change_id, content, received_at)
                        VALUES (:accountId, :changeId, CAST(:content AS jsonb), :at)
                        """)
                .param("accountId", accountId)
                .param("changeId", changeId)
                .param("content", json.writeValueAsString(content))
                .param("at", utc(at))
                .update();
    }

    /** The newest first, only those older than {@code before} when it is given. */
    List<Notification> page(UUID accountId, Long before, int limit) {
        return jdbc.sql("""
                        SELECT id, change_id, content::text AS content, received_at, read_at IS NOT NULL AS read,
                            read_at
                        FROM notification WHERE account_id = :accountId AND id < :before ORDER BY id DESC LIMIT :limit
                        """)
                .param("accountId", accountId)
                .param("before", before == null ? Long.MAX_VALUE : before)
                .param("limit", limit)
                .query(this::notification).list();
    }

    int unread(UUID accountId) {
        return jdbc.sql("SELECT count(*) FROM notification WHERE account_id = :accountId AND read_at IS NULL")
                .param("accountId", accountId)
                .query(Integer.class).single();
    }

    /** Marks those of the account not read yet; the rows are taken in order, so markings never block each other. */
    void markRead(UUID accountId, List<Long> ids, Instant at) {
        jdbc.sql("""
                        UPDATE notification SET read_at = :at WHERE id IN (
                            SELECT id FROM notification
                            WHERE account_id = :accountId AND id IN (:ids) AND read_at IS NULL
                            ORDER BY id FOR UPDATE)
                        """)
                .param("at", utc(at))
                .param("accountId", accountId)
                .param("ids", ids)
                .update();
    }

    private Notification notification(ResultSet row, int n) throws SQLException {
        OffsetDateTime readAt = row.getObject("read_at", OffsetDateTime.class);
        return new Notification(row.getLong("id"), row.getObject("change_id", UUID.class),
                json.readValue(row.getString("content"), Content.class),
                row.getObject("received_at", OffsetDateTime.class).toInstant(), row.getBoolean("read"),
                readAt == null ? null : readAt.toInstant());
    }

    private Follower follower(ResultSet row, int n) throws SQLException {
        TargetCopy target = new TargetCopy(row.getString("label"), texts(row.getArray("line_ids")),
                texts(row.getArray("stop_ids")), texts(row.getArray("trip_ids")),
                json.readValue(row.getString("copy"), TargetCopy.Copy.class));
        return new Follower(row.getObject("account_id", UUID.class),
                new Followed(TargetKind.valueOf(row.getString("kind")), row.getString("target_id"), target,
                        row.getObject("ends_on", LocalDate.class)));
    }

    private static List<String> texts(Array array) throws SQLException {
        return List.of((String[]) array.getArray());
    }

    private static OffsetDateTime utc(Instant instant) {
        return OffsetDateTime.ofInstant(instant, ZoneOffset.UTC);
    }
}
