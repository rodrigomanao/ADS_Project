package metro.core.account;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Body of POST /api/v1/accounts (contracts/accounts-api.yaml, RegistrationRequest; C-01, A-01). Name and email
 * are trimmed before validation, so the name limit applies "after trimming" (data-model.md).
 */
public record RegistrationRequest(
        @NotBlank @Size(max = 100) String name,
        @NotBlank @Email @Size(max = 254) String email,
        @NotNull @Size(min = 8, max = 72) String password) {

    public RegistrationRequest {
        name = name == null ? null : name.trim();
        email = email == null ? null : email.trim();
    }

    @Override
    public String toString() {
        return "RegistrationRequest[email=" + email + "]";
    }
}
