package metro.core.security;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.Map;
import java.util.Optional;
import metro.core.account.Account;
import metro.core.account.AccountRepository;
import metro.core.account.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Sign-in ("login" in the contract) for passengers and staff (US2; FR-003, FR-011) and the public signing key.
 * A wrong password and an unknown email get the same answer, and an unknown email still runs a BCrypt check so
 * the response time does not reveal whether the email exists.
 */
@RestController
public class LoginController {

    private final AccountRepository accounts;
    private final PasswordEncoder passwordEncoder;
    private final TokenService tokens;
    private final SigningKeys keys;
    private final String unknownAccountHash;

    public LoginController(AccountRepository accounts, PasswordEncoder passwordEncoder, TokenService tokens,
            SigningKeys keys) {
        this.accounts = accounts;
        this.passwordEncoder = passwordEncoder;
        this.tokens = tokens;
        this.keys = keys;
        this.unknownAccountHash = passwordEncoder.encode("unknown-account");
    }

    /** Body of POST /api/v1/auth/login (contracts/accounts-api.yaml, LoginRequest). */
    public record LoginRequest(@NotBlank @Size(max = 254) String email, @NotNull @Size(max = 72) String password) {

        @Override
        public String toString() {
            return "LoginRequest[email=" + email + "]";
        }
    }

    /** contracts/accounts-api.yaml, LoginResponse. */
    public record LoginResponse(String accessToken, String tokenType, long expiresIn, Profile profile) {
    }

    /** signIn: public (x-access: public). */
    @PostMapping("/api/v1/auth/login")
    LoginResponse signIn(@Valid @RequestBody LoginRequest request) {
        Optional<Account> account = accounts.findByEmail(request.email());
        String hash = account.map(Account::passwordHash).orElse(unknownAccountHash);
        boolean matches = passwordEncoder.matches(request.password(), hash);
        if (account.isEmpty() || !matches) {
            throw new ApiException(ErrorCode.INVALID_CREDENTIALS);
        }
        TokenService.IssuedToken token = tokens.issue(account.get());
        return new LoginResponse(token.value(), "Bearer", token.expiresInSeconds(), account.get().profile());
    }

    /** getSigningKeys: public key only, for documentation and tests (P-02). */
    @GetMapping("/.well-known/jwks.json")
    Map<String, Object> signingKeys() {
        return new com.nimbusds.jose.jwk.JWKSet(keys.publicJwk()).toJSONObject();
    }
}
