package metro.core.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import metro.core.PostgresTestSupport;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;

/** T010: AccountRepository against PostgreSQL (data-model.md, P-09, P-11). */
class AccountRepositoryTest {

    private AccountRepository repository;

    @BeforeEach
    void setUp() {
        repository = new AccountRepository(JdbcClient.create(PostgresTestSupport.migratedDatabase()));
    }

    @Test
    void insertsAndFindsById() {
        Account account = account("ana@example.test", Profile.PASSENGER);
        repository.insert(account);

        Account found = repository.findById(account.id()).orElseThrow();

        assertThat(found.email()).isEqualTo("ana@example.test");
        assertThat(found.name()).isEqualTo("Ana Silva");
        assertThat(found.passwordHash()).isEqualTo(account.passwordHash());
        assertThat(found.profile()).isEqualTo(Profile.PASSENGER);
        assertThat(found.createdAt().toInstant()).isEqualTo(account.createdAt().toInstant());
    }

    @Test
    void storesEmailLowerCasedAndFindsItInAnyCase() {
        repository.insert(account(" Ana@Example.TEST ", Profile.STAFF));

        Account found = repository.findByEmail("ANA@example.test").orElseThrow();

        assertThat(found.email()).isEqualTo("ana@example.test");
        assertThat(found.profile()).isEqualTo(Profile.STAFF);
    }

    @Test
    void unknownEmailOrIdIsEmpty() {
        assertThat(repository.findByEmail("nobody@example.test")).isEmpty();
        assertThat(repository.findById(UUID.randomUUID())).isEmpty();
    }

    @Test
    void duplicateEmailInAnyCaseIsRejected() {
        repository.insert(account("ana@example.test", Profile.PASSENGER));

        assertThrows(DuplicateKeyException.class,
                () -> repository.insert(account("ANA@example.test", Profile.PASSENGER)));
    }

    @Test
    void updatesTheName() {
        Account account = account("ana@example.test", Profile.PASSENGER);
        repository.insert(account);

        assertThat(repository.updateName(account.id(), "Ana Costa")).isTrue();
        assertThat(repository.findById(account.id()).orElseThrow().name()).isEqualTo("Ana Costa");
        assertThat(repository.updateName(UUID.randomUUID(), "Nobody")).isFalse();
    }

    @Test
    void toStringLeavesOutThePasswordHash() {
        assertThat(account("ana@example.test", Profile.PASSENGER).toString()).doesNotContain("$2a$");
    }

    private static Account account(String email, Profile profile) {
        return new Account(UUID.randomUUID(), email, "Ana Silva", "$2a$10$abcdefghijklmnopqrstuv", profile,
                OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS));
    }
}
