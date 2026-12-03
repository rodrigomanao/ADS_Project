package metro.notification.subscriptions;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import metro.notification.network.TargetCopy;
import metro.notification.network.TargetKind;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.json.JsonMapper;

/** The table {@code subscription} (data-model.md). Nothing is deleted (TD-06). */
@Repository
public class SubscriptionRepository {

    private final JdbcClient jdbc;
    private final JsonMapper json;

    public SubscriptionRepository(JdbcClient jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    /** The active subscriptions of an account, newest first. */
    public List<Subscription> active(UUID accountId) {
        return jdbc.sql("""
                        SELECT kind, target_id, label, created_at FROM subscription
                        WHERE account_id = :accountId AND cancelled_at IS NULL ORDER BY created_at DESC, id
                        """)
                .param("accountId", accountId)
                .query(SubscriptionRepository::subscription).list();
    }

    public Optional<Subscription> find(UUID accountId, TargetKind kind, String targetId) {
        return jdbc.sql("""
                        SELECT kind, target_id, label, created_at FROM subscription
                        WHERE account_id = :accountId AND kind = :kind AND target_id = :targetId
                            AND cancelled_at IS NULL
                        """)
                .param("accountId", accountId)
                .param("kind", kind.name())
                .param("targetId", targetId)
                .query(SubscriptionRepository::subscription).optional();
    }

    /** Stores an active subscription; false when the account already has one to the target. */
    public boolean add(UUID accountId, Subscription subscription, TargetCopy target) {
        return jdbc.sql("""
                        INSERT INTO subscription (id, account_id, kind, target_id, label, line_ids, stop_ids,
                            trip_ids, copy, created_at)
                        VALUES (:id, :accountId, :kind, :targetId, :label, :lineIds, :stopIds, :tripIds,
                            CAST(:copy AS jsonb), :createdAt)
                        ON CONFLICT (account_id, kind, target_id) WHERE cancelled_at IS NULL DO NOTHING
                        """)
                .param("id", UUID.randomUUID())
                .param("accountId", accountId)
                .param("kind", subscription.kind().name())
                .param("targetId", subscription.targetId())
                .param("label", subscription.label())
                .param("lineIds", target.lineIds().toArray(String[]::new))
                .param("stopIds", target.stopIds().toArray(String[]::new))
                .param("tripIds", target.tripIds().toArray(String[]::new))
                .param("copy", json.writeValueAsString(target.copy()))
                .param("createdAt", utc(subscription.createdAt()))
                .update() == 1;
    }

    /** Ends the active subscription, if there is one; never before it started, even if the clock went back. */
    public void cancel(UUID accountId, TargetKind kind, String targetId, Instant at) {
        jdbc.sql("""
                        UPDATE subscription SET cancelled_at = GREATEST(created_at, :at)
                        WHERE account_id = :accountId AND kind = :kind AND target_id = :targetId
                            AND cancelled_at IS NULL
                        """)
                .param("at", utc(at))
                .param("accountId", accountId)
                .param("kind", kind.name())
                .param("targetId", targetId)
                .update();
    }

    private static Subscription subscription(ResultSet row, int n) throws SQLException {
        return new Subscription(TargetKind.valueOf(row.getString("kind")), row.getString("target_id"),
                row.getString("label"), row.getObject("created_at", OffsetDateTime.class).toInstant());
    }

    private static OffsetDateTime utc(Instant instant) {
        return OffsetDateTime.ofInstant(instant, ZoneOffset.UTC);
    }
}
