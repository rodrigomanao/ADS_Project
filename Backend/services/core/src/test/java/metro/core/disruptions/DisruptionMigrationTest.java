package metro.core.disruptions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import metro.core.PooledDatabase;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 004 T003: V8 on PostgreSQL refuses what data-model.md does not allow. */
class DisruptionMigrationTest {

    private static final UUID STAFF = UUID.randomUUID();
    private static final String TRIP = "mm-2026-11-28-s2-DU-1-647";
    private static final OffsetDateTime START = OffsetDateTime.parse("2026-12-03T10:00:00Z");

    private static JdbcClient jdbc;

    @BeforeAll
    static void migrate() {
        jdbc = JdbcClient.create(PooledDatabase.migrated());
        jdbc.sql("INSERT INTO account (id, email, name, password_hash, profile, created_at) "
                        + "VALUES (:id, 'staff@example.test', 'Staff', 'hash', 'STAFF', :at)")
                .param("id", STAFF).param("at", START).update();
    }

    static Stream<Arguments> valid() {
        return Stream.of(
                Arguments.of("delay of a line", lineDelay()),
                Arguments.of("delay of a trip", trip("DELAY", Map.of("delay_minutes", 180))),
                Arguments.of("cancellation of a line", line("CANCELLATION", Map.of())),
                Arguments.of("cancellation of a trip", trip("CANCELLATION", Map.of())),
                Arguments.of("diversion of a line", line("DIVERSION", Map.of("notice", "n".repeat(500)))),
                Arguments.of("diversion of a trip", trip("DIVERSION", Map.of("notice", "Road works."))),
                Arguments.of("stop", stop()),
                Arguments.of("closed", with(lineDelay(), "closed_by", STAFF, "closed_at", START)));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource
    void valid(String name, Map<String, Object> row) {
        assertThatCode(() -> insert(row)).doesNotThrowAnyException();
    }

    static Stream<Arguments> refused() {
        return Stream.of(
                Arguments.of("unknown type", line("STRIKE", Map.of())),
                Arguments.of("unknown scope", with(lineDelay(), "scope", "ZONE")),
                Arguments.of("stop type on a line", line("STOP", Map.of())),
                Arguments.of("delay of a stop", with(stop(), "type", "DELAY", "delay_minutes", 5)),
                Arguments.of("line without line", with(lineDelay(), "line_id", null)),
                Arguments.of("line with trip", with(lineDelay(), "trip_id", TRIP)),
                Arguments.of("line with service date", with(lineDelay(), "service_date", LocalDate.now())),
                Arguments.of("line with stop", with(lineDelay(), "stop_id", "stop-coimbra-b")),
                Arguments.of("line without local period", with(lineDelay(), "local_start", null)),
                Arguments.of("line without local end", with(lineDelay(), "local_end", null)),
                Arguments.of("trip without line", with(tripCancellation(), "line_id", null)),
                Arguments.of("trip without trip", with(tripCancellation(), "trip_id", null)),
                Arguments.of("trip without date", with(tripCancellation(), "service_date", null)),
                Arguments.of("trip with local period", with(tripCancellation(),
                        "local_start", LocalDateTime.parse("2026-12-03T10:00"),
                        "local_end", LocalDateTime.parse("2026-12-03T11:00"))),
                Arguments.of("stop with line", with(stop(), "line_id", "line-1")),
                Arguments.of("stop without stop", with(stop(), "stop_id", null)),
                Arguments.of("stop without local period", with(stop(), "local_start", null, "local_end", null)),
                Arguments.of("delay without minutes", line("DELAY", Map.of())),
                Arguments.of("delay of 0", line("DELAY", Map.of("delay_minutes", 0))),
                Arguments.of("delay of 181", line("DELAY", Map.of("delay_minutes", 181))),
                Arguments.of("cancellation with minutes", line("CANCELLATION", Map.of("delay_minutes", 5))),
                Arguments.of("diversion without notice", line("DIVERSION", Map.of())),
                Arguments.of("empty notice", line("CANCELLATION", Map.of("notice", ""))),
                Arguments.of("blank notice", line("CANCELLATION", Map.of("notice", "  "))),
                Arguments.of("untrimmed notice", line("CANCELLATION", Map.of("notice", " x"))),
                Arguments.of("notice of 501", line("CANCELLATION", Map.of("notice", "n".repeat(501)))),
                Arguments.of("end at start", with(lineDelay(), "period_end", START)),
                Arguments.of("end before start", with(lineDelay(), "period_end", START.minusMinutes(1))),
                Arguments.of("closed by nobody", with(lineDelay(), "closed_at", START)),
                Arguments.of("closed at no time", with(lineDelay(), "closed_by", STAFF)),
                Arguments.of("unknown line", with(lineDelay(), "line_id", "line-9")),
                Arguments.of("unknown trip", with(tripCancellation(), "trip_id", "trip-9")),
                Arguments.of("unknown stop", with(stop(), "stop_id", "stop-9")),
                Arguments.of("unknown author", with(lineDelay(), "created_by", UUID.randomUUID())),
                Arguments.of("unknown closer", with(lineDelay(), "closed_by", UUID.randomUUID(), "closed_at", START)));
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource
    void refused(String name, Map<String, Object> row) {
        assertThatThrownBy(() -> insert(row)).isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageNotContaining("does not exist");
    }

    @Test
    void affectedStopIsRecordedOnceAndMustExist() {
        UUID id = insert(line("DIVERSION", Map.of("notice", "Road works.")));
        addStop(id, "stop-coimbra-b");

        assertThatThrownBy(() -> addStop(id, "stop-coimbra-b")).isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> addStop(id, "stop-9")).isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> addStop(UUID.randomUUID(), "stop-coimbra-b"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void requestKeyIsClaimedOncePerAccount() {
        UUID key = UUID.randomUUID();
        claim(STAFF, key);

        assertThatThrownBy(() -> claim(STAFF, key)).isInstanceOf(DataIntegrityViolationException.class);
        assertThatCode(() -> claim(UUID.randomUUID(), key)).doesNotThrowAnyException();
    }

    @Test
    void outboxKeepsOneRowPerEvent() {
        UUID event = UUID.randomUUID();
        addEvent(event);

        assertThatThrownBy(() -> addEvent(event)).isInstanceOf(DataIntegrityViolationException.class);
        assertThat(jdbc.sql("SELECT COUNT(*) FROM outbox_event WHERE published_at IS NULL AND event_id = :id")
                .param("id", event).query(Integer.class).single()).isEqualTo(1);
    }

    private static Map<String, Object> line(String type, Map<String, Object> extra) {
        Map<String, Object> row = base(type, "LINE");
        row.put("line_id", "line-1");
        row.put("local_start", LocalDateTime.parse("2026-12-03T10:00"));
        row.put("local_end", LocalDateTime.parse("2026-12-03T12:00"));
        row.putAll(extra);
        return row;
    }

    private static Map<String, Object> lineDelay() {
        return line("DELAY", Map.of("delay_minutes", 1));
    }

    private static Map<String, Object> trip(String type, Map<String, Object> extra) {
        Map<String, Object> row = base(type, "TRIP");
        row.put("line_id", "line-1");
        row.put("trip_id", TRIP);
        row.put("service_date", LocalDate.parse("2026-12-03"));
        row.putAll(extra);
        return row;
    }

    private static Map<String, Object> tripCancellation() {
        return trip("CANCELLATION", Map.of());
    }

    private static Map<String, Object> stop() {
        Map<String, Object> row = base("STOP", "STOP");
        row.put("stop_id", "stop-coimbra-b");
        row.put("local_start", LocalDateTime.parse("2026-12-03T10:00"));
        row.put("local_end", LocalDateTime.parse("2026-12-03T12:00"));
        return row;
    }

    private static Map<String, Object> base(String type, String scope) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("type", type);
        row.put("scope", scope);
        row.put("period_start", START);
        row.put("period_end", START.plusHours(2));
        row.put("created_by", STAFF);
        row.put("created_at", START);
        return row;
    }

    private static Map<String, Object> with(Map<String, Object> row, Object... changes) {
        Map<String, Object> changed = new LinkedHashMap<>(row);
        for (int i = 0; i < changes.length; i += 2) {
            changed.put((String) changes[i], changes[i + 1]);
        }
        return changed;
    }

    private static UUID insert(Map<String, Object> row) {
        UUID id = UUID.randomUUID();
        Map<String, Object> values = with(row, "id", id);
        String columns = String.join(", ", values.keySet());
        String parameters = values.keySet().stream().map(name -> ":" + name).collect(Collectors.joining(", "));
        jdbc.sql("INSERT INTO disruption (" + columns + ") VALUES (" + parameters + ")").params(values).update();
        return id;
    }

    private static void addStop(UUID disruption, String stop) {
        jdbc.sql("INSERT INTO disruption_stop (disruption_id, stop_id) VALUES (:id, :stop)")
                .param("id", disruption).param("stop", stop).update();
    }

    private static void claim(UUID account, UUID key) {
        jdbc.sql("INSERT INTO disruption_request (account_id, request_id) VALUES (:account, :key)")
                .param("account", account).param("key", key).update();
    }

    private static void addEvent(UUID id) {
        jdbc.sql("INSERT INTO outbox_event (event_id, routing_key, payload, created_at) "
                        + "VALUES (:id, 'a.b.v1', '{}', :at)")
                .param("id", id).param("at", START).update();
    }
}
