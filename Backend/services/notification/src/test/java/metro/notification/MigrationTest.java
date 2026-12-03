package metro.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.time.OffsetDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.annotation.Transactional;

/** 009 T004: V1 in schema notification of PostgreSQL (data-model.md). Every test is rolled back. */
@SpringBootTest
@Transactional
class MigrationTest {

    private static final OffsetDateTime AT = OffsetDateTime.parse("2026-12-03T10:00:00Z");
    private static final UUID ACCOUNT = UUID.fromString("00000000-0000-0000-0000-000000000001");

    @DynamicPropertySource
    static void containers(DynamicPropertyRegistry registry) {
        ContainersSupport.register(registry);
    }

    @Autowired
    private JdbcClient jdbc;

    @Test
    void migratesItsOwnSchema() {
        assertThat(jdbc.sql("SELECT current_schema()").query(String.class).single()).isEqualTo("notification");
        assertThat(jdbc.sql("""
                        SELECT table_name FROM information_schema.tables WHERE table_schema = 'notification'
                        """).query(String.class).list())
                .contains("subscription", "preference", "processed_change", "notification");
    }

    @ParameterizedTest
    @ValueSource(strings = {"LINE", "STOP", "TRIP"})
    void acceptsEachKindOfSubscription(String kind) {
        assertThat(subscribe(ACCOUNT, kind, "target-1", AT, null)).isEqualTo(1);
    }

    @ParameterizedTest
    @ValueSource(strings = {"DIRECTION", "line", ""})
    void refusesAnotherKind(String kind) {
        assertThrows(DataIntegrityViolationException.class, () -> subscribe(ACCOUNT, kind, "target-1", AT, null));
    }

    @ParameterizedTest
    @ValueSource(strings = {"account_id", "kind", "target_id", "label", "line_ids", "stop_ids", "trip_ids", "copy",
        "created_at"})
    void refusesASubscriptionWithoutARequiredColumn(String column) {
        subscribe(ACCOUNT, "LINE", "line-1", AT, null);
        assertThrows(DataIntegrityViolationException.class,
                () -> jdbc.sql("UPDATE subscription SET " + column + " = NULL").update());
    }

    @ParameterizedTest
    @CsvSource({"target_id, 255", "label, 500"})
    void boundsTheTexts(String column, int length) {
        subscribe(ACCOUNT, "LINE", "line-1", AT, null);
        assertThat(setText(column, "x".repeat(length))).isEqualTo(1);
        assertThrows(DataIntegrityViolationException.class, () -> setText(column, "x".repeat(length + 1)));
    }

    @ParameterizedTest
    @ValueSource(strings = {"target_id", "label"})
    void refusesAnEmptyText(String column) {
        subscribe(ACCOUNT, "LINE", "line-1", AT, null);
        assertThrows(DataIntegrityViolationException.class, () -> setText(column, " "));
    }

    @Test
    void refusesACancellationBeforeTheSubscription() {
        assertThrows(DataIntegrityViolationException.class,
                () -> subscribe(ACCOUNT, "LINE", "line-1", AT, AT.minusSeconds(1)));
    }

    @Test
    void acceptsACancellationAtTheSameInstant() {
        assertThat(subscribe(ACCOUNT, "LINE", "line-1", AT, AT)).isEqualTo(1);
    }

    @Test
    void refusesASecondActiveSubscription() {
        subscribe(ACCOUNT, "LINE", "line-1", AT, null);
        assertThrows(DuplicateKeyException.class, () -> subscribe(ACCOUNT, "LINE", "line-1", AT, null));
    }

    @Test
    void keepsCancelledOnesNextToANewActiveOne() {
        subscribe(ACCOUNT, "LINE", "line-1", AT, AT);
        subscribe(ACCOUNT, "LINE", "line-1", AT, AT);
        assertThat(subscribe(ACCOUNT, "LINE", "line-1", AT, null)).isEqualTo(1);
    }

    @Test
    void anotherKindTargetOrAccountIsAnotherSubscription() {
        subscribe(ACCOUNT, "LINE", "line-1", AT, null);
        assertThat(subscribe(ACCOUNT, "STOP", "line-1", AT, null)).isEqualTo(1);
        assertThat(subscribe(ACCOUNT, "LINE", "line-2", AT, null)).isEqualTo(1);
        assertThat(subscribe(UUID.randomUUID(), "LINE", "line-1", AT, null)).isEqualTo(1);
    }

    @ParameterizedTest
    @ValueSource(strings = {"DELAY", "CANCELLATION", "DIVERSION", "STOP"})
    void acceptsEachPreference(String type) {
        assertThat(prefer(type)).isEqualTo(1);
    }

    @Test
    void refusesAnotherChangeType() {
        assertThrows(DataIntegrityViolationException.class, () -> prefer("SCHEDULE"));
    }

    @Test
    void refusesASecondPreferenceOfOneType() {
        prefer("DELAY");
        assertThrows(DuplicateKeyException.class, () -> prefer("DELAY"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"enabled", "updated_at"})
    void refusesAPreferenceWithoutARequiredColumn(String column) {
        prefer("DELAY");
        assertThrows(DataIntegrityViolationException.class,
                () -> jdbc.sql("UPDATE preference SET " + column + " = NULL").update());
    }

    @Test
    void refusesASecondClaimOfOneChange() {
        UUID change = claim();
        assertThrows(DuplicateKeyException.class, () -> claim(change));
    }

    @ParameterizedTest
    @ValueSource(strings = {"event_id", "processed_at"})
    void refusesAClaimWithoutARequiredColumn(String column) {
        claim();
        assertThrows(DataIntegrityViolationException.class,
                () -> jdbc.sql("UPDATE processed_change SET " + column + " = NULL").update());
    }

    @Test
    void acceptsOneNotificationPerPassengerAndChange() {
        UUID change = claim();
        assertThat(notify(ACCOUNT, change, null)).isEqualTo(1);
        assertThat(notify(UUID.randomUUID(), change, AT)).isEqualTo(1);
        assertThat(notify(ACCOUNT, claim(), null)).isEqualTo(1);
    }

    @Test
    void refusesASecondNotificationOfOneChange() {
        UUID change = claim();
        notify(ACCOUNT, change, null);
        assertThrows(DuplicateKeyException.class, () -> notify(ACCOUNT, change, null));
    }

    @Test
    void refusesANotificationOfAnUnknownChange() {
        assertThrows(DataIntegrityViolationException.class, () -> notify(ACCOUNT, UUID.randomUUID(), null));
    }

    @ParameterizedTest
    @ValueSource(strings = {"account_id", "change_id", "content", "received_at"})
    void refusesANotificationWithoutARequiredColumn(String column) {
        notify(ACCOUNT, claim(), null);
        assertThrows(DataIntegrityViolationException.class,
                () -> jdbc.sql("UPDATE notification SET " + column + " = NULL").update());
    }

    private int subscribe(UUID account, String kind, String target, OffsetDateTime created, OffsetDateTime cancelled) {
        return jdbc.sql("""
                        INSERT INTO subscription (id, account_id, kind, target_id, label, line_ids, stop_ids, trip_ids,
                            copy, created_at, cancelled_at)
                        VALUES (:id, :account, :kind, :target, 'Label', '{line-1}', '{stop-1}', '{}', '{}'::jsonb,
                            :created, :cancelled)
                        """)
                .param("id", UUID.randomUUID()).param("account", account).param("kind", kind)
                .param("target", target).param("created", created)
                .param("cancelled", cancelled, java.sql.Types.TIMESTAMP_WITH_TIMEZONE).update();
    }

    private int setText(String column, String value) {
        return jdbc.sql("UPDATE subscription SET " + column + " = :value WHERE account_id = :account")
                .param("value", value).param("account", ACCOUNT).update();
    }

    private int prefer(String type) {
        return jdbc.sql("""
                        INSERT INTO preference (account_id, change_type, enabled, updated_at)
                        VALUES (:account, :type, false, :at)
                        """).param("account", ACCOUNT).param("type", type).param("at", AT).update();
    }

    private UUID claim() {
        UUID change = UUID.randomUUID();
        claim(change);
        return change;
    }

    private void claim(UUID change) {
        jdbc.sql("INSERT INTO processed_change (change_id, event_id, processed_at) VALUES (:id, :event, :at)")
                .param("id", change).param("event", UUID.randomUUID()).param("at", AT).update();
    }

    private int notify(UUID account, UUID change, OffsetDateTime read) {
        return jdbc.sql("""
                        INSERT INTO notification (account_id, change_id, content, received_at, read_at)
                        VALUES (:account, :change, '{}'::jsonb, :at, :read)
                        """)
                .param("account", account).param("change", change).param("at", AT)
                .param("read", read, java.sql.Types.TIMESTAMP_WITH_TIMEZONE).update();
    }
}
