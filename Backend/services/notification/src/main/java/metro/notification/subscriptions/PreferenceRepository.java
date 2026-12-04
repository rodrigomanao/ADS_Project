package metro.notification.subscriptions;

import java.sql.ResultSet;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The table {@code preference}; no row means on (FR-007). */
@Repository
public class PreferenceRepository {

    private final JdbcClient jdbc;
    private final Clock clock;

    public PreferenceRepository(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** The five types, always, in the order of {@link ChangeType}. */
    public List<Preference> of(UUID accountId) {
        Set<ChangeType> off = jdbc.sql("""
                        SELECT change_type FROM preference WHERE account_id = :accountId AND NOT enabled
                        """)
                .param("accountId", accountId)
                .query((ResultSet row, int n) -> ChangeType.valueOf(row.getString("change_type"))).set();
        return Arrays.stream(ChangeType.values()).map(type -> new Preference(type, !off.contains(type))).toList();
    }

    public Preference set(UUID accountId, ChangeType type, boolean enabled) {
        jdbc.sql("""
                        INSERT INTO preference (account_id, change_type, enabled, updated_at)
                        VALUES (:accountId, :type, :enabled, :at)
                        ON CONFLICT (account_id, change_type)
                        DO UPDATE SET enabled = EXCLUDED.enabled, updated_at = EXCLUDED.updated_at
                        """)
                .param("accountId", accountId)
                .param("type", type.name())
                .param("enabled", enabled)
                .param("at", OffsetDateTime.ofInstant(clock.instant(), ZoneOffset.UTC))
                .update();
        return new Preference(type, enabled);
    }
}
