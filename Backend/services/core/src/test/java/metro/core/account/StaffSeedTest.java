package metro.core.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import metro.core.PostgresTestSupport;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

/** T017: staff accounts come only from STAFF_SEED_ACCOUNTS (FR-004, FR-012, Q-05, P-07). */
@ExtendWith(OutputCaptureExtension.class)
class StaffSeedTest {

    private final PasswordEncoder encoder = new BCryptPasswordEncoder();
    private JdbcClient jdbc;
    private AccountRepository repository;

    @BeforeEach
    void setUp() {
        jdbc = JdbcClient.create(PostgresTestSupport.migratedDatabase());
        repository = new AccountRepository(jdbc);
    }

    @Test
    void createsTheListedStaffAccounts(CapturedOutput output) {
        new StaffSeeder(repository, encoder, "ops@example.test:Operations Desk:seed-pass-1;"
                + " Boss@Example.test : Head of Operations : pass:with:colons").run(null);

        Account ops = repository.findByEmail("ops@example.test").orElseThrow();
        assertThat(ops.profile()).isEqualTo(Profile.STAFF);
        assertThat(ops.name()).isEqualTo("Operations Desk");
        assertThat(encoder.matches("seed-pass-1", ops.passwordHash())).isTrue();
        Account boss = repository.findByEmail("boss@example.test").orElseThrow();
        assertThat(encoder.matches("pass:with:colons", boss.passwordHash())).isTrue();
        assertThat(output.getAll()).doesNotContain("seed-pass-1").doesNotContain("pass:with:colons");
    }

    @Test
    void runningAgainDoesNotDuplicateOrChangeAccounts() {
        StaffSeeder seeder = new StaffSeeder(repository, encoder, "ops@example.test:Operations Desk:seed-pass-1");
        seeder.run(null);
        Account first = repository.findByEmail("ops@example.test").orElseThrow();

        seeder.run(null);

        assertThat(count()).isEqualTo(1);
        assertThat(repository.findByEmail("ops@example.test").orElseThrow().passwordHash())
                .isEqualTo(first.passwordHash());
    }

    @Test
    void emptyVariableCreatesNothing() {
        new StaffSeeder(repository, encoder, "").run(null);
        new StaffSeeder(repository, encoder, null).run(null);

        assertThat(count()).isZero();
    }

    @Test
    void malformedEntryStopsStartupWithoutShowingThePassword() {
        IllegalStateException error = assertThrows(IllegalStateException.class,
                () -> new StaffSeeder(repository, encoder, "ops@example.test:no-password-part").run(null));

        assertThat(error.getMessage()).contains("STAFF_SEED_ACCOUNTS").doesNotContain("no-password-part");
    }

    private int count() {
        return jdbc.sql("SELECT COUNT(*) FROM account").query(Integer.class).single();
    }
}
