package metro.core.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import javax.sql.DataSource;
import metro.core.PostgresTestSupport;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;

/** T005 and T006: V1 and V2 applied by Flyway in schema core of PostgreSQL (TD-02, P-10, data-model.md). */
class AccountMigrationTest {

    private JdbcClient jdbc;

    @BeforeEach
    void migrate() {
        DataSource dataSource = PostgresTestSupport.migratedDatabase();
        jdbc = JdbcClient.create(dataSource);
    }

    @Test
    void migrationsCreateTheTablesInSchemaCore() {
        List<String> tables = jdbc.sql("SELECT table_name FROM information_schema.tables "
                        + "WHERE table_schema = 'core' ORDER BY table_name")
                .query(String.class).list();

        assertThat(tables).contains("account", "network_line", "network_stop", "stop_on_line",
                "flyway_schema_history");
    }

    @Test
    void secondAccountWithTheSameEmailIsRejected() {
        insert("ana@example.test", "PASSENGER");

        assertThrows(DuplicateKeyException.class, () -> insert("ana@example.test", "STAFF"));
    }

    @Test
    void emailMustBeStoredLowerCased() {
        assertThrows(DataIntegrityViolationException.class, () -> insert("Ana@Example.test", "PASSENGER"));
    }

    @Test
    void profileMustBePassengerOrStaff() {
        assertThrows(DataIntegrityViolationException.class, () -> insert("bob@example.test", "ADMIN"));
    }

    @Test
    void nameMustNotBeEmpty() {
        assertThrows(DataIntegrityViolationException.class, () -> jdbc.sql(
                "INSERT INTO account (id, email, name, password_hash, profile, created_at) "
                        + "VALUES (:id, 'carl@example.test', '', 'hash', 'PASSENGER', :at)")
                .param("id", UUID.randomUUID()).param("at", OffsetDateTime.now()).update());
    }

    private void insert(String email, String profile) {
        jdbc.sql("INSERT INTO account (id, email, name, password_hash, profile, created_at) "
                        + "VALUES (:id, :email, 'Ana', 'hash', :profile, :at)")
                .param("id", UUID.randomUUID())
                .param("email", email)
                .param("profile", profile)
                .param("at", OffsetDateTime.now())
                .update();
    }
}
