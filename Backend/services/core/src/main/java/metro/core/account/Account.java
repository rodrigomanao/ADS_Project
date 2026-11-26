package metro.core.account;

import java.time.OffsetDateTime;
import java.util.Objects;
import java.util.UUID;

/**
 * A person who can sign in (data-model.md). The email is stored lower-cased; the password exists only as a
 * BCrypt hash, which {@link #toString()} leaves out (FR-012).
 */
public record Account(UUID id, String email, String name, String passwordHash, Profile profile,
        OffsetDateTime createdAt) {

    public Account {
        Objects.requireNonNull(id);
        Objects.requireNonNull(email);
        Objects.requireNonNull(name);
        Objects.requireNonNull(passwordHash);
        Objects.requireNonNull(profile);
        Objects.requireNonNull(createdAt);
    }

    @Override
    public String toString() {
        return "Account[id=" + id + ", email=" + email + ", profile=" + profile + "]";
    }
}
