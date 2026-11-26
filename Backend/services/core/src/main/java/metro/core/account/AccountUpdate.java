package metro.core.account;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Body of PATCH /api/v1/accounts/me: only the name is editable (P-08); trimmed before validation. */
public record AccountUpdate(@NotBlank @Size(max = 100) String name) {

    public AccountUpdate {
        name = name == null ? null : name.trim();
    }
}
