package metro.core.account;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Data access for table {@code account} in schema {@code core} (plan P-10, P-11). Only core writes this table.
 * Emails are lower-cased here, so look-ups ignore letter case (A-03).
 */
@Repository
public class AccountRepository {

    private static final String COLUMNS = "id, email, name, password_hash, profile, created_at";

    private final JdbcClient jdbc;

    public AccountRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Inserts a new account.
     *
     * @throws org.springframework.dao.DuplicateKeyException if the email is already registered (P-09)
     */
    public void insert(Account account) {
        jdbc.sql("INSERT INTO account (" + COLUMNS + ") VALUES (:id, :email, :name, :hash, :profile, :createdAt)")
                .param("id", account.id())
                .param("email", normalize(account.email()))
                .param("name", account.name())
                .param("hash", account.passwordHash())
                .param("profile", account.profile().name())
                .param("createdAt", account.createdAt())
                .update();
    }

    public Optional<Account> findByEmail(String email) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM account WHERE email = :email")
                .param("email", normalize(email))
                .query(AccountRepository::map)
                .optional();
    }

    public Optional<Account> findById(UUID id) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM account WHERE id = :id")
                .param("id", id)
                .query(AccountRepository::map)
                .optional();
    }

    /** Changes the name; returns false when no account has this id. */
    public boolean updateName(UUID id, String name) {
        return jdbc.sql("UPDATE account SET name = :name WHERE id = :id")
                .param("name", name)
                .param("id", id)
                .update() == 1;
    }

    static String normalize(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private static Account map(ResultSet row, int rowNumber) throws SQLException {
        return new Account(
                row.getObject("id", UUID.class),
                row.getString("email"),
                row.getString("name"),
                row.getString("password_hash"),
                Profile.valueOf(row.getString("profile")),
                row.getObject("created_at", OffsetDateTime.class));
    }
}
