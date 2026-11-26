package metro.core.account;

import java.time.OffsetDateTime;
import java.util.UUID;

/** An account as returned by the API (contracts/accounts-api.yaml, Account); never includes the password hash. */
public record AccountResponse(UUID id, String name, String email, Profile profile, OffsetDateTime createdAt) {

    public static AccountResponse from(Account account) {
        return new AccountResponse(account.id(), account.name(), account.email(), account.profile(),
                account.createdAt());
    }
}
