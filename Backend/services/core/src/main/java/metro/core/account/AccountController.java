package metro.core.account;

import jakarta.validation.Valid;
import java.net.URI;
import java.util.UUID;
import metro.core.security.ApiException;
import metro.core.security.ErrorCode;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Account endpoints of contracts/accounts-api.yaml. */
@RestController
@RequestMapping("/api/v1/accounts")
public class AccountController {

    private final RegistrationService registrationService;
    private final AccountRepository repository;

    public AccountController(RegistrationService registrationService, AccountRepository repository) {
        this.registrationService = registrationService;
        this.repository = repository;
    }

    /** registerPassenger: public (x-access: public). */
    @PostMapping
    ResponseEntity<AccountResponse> register(@Valid @RequestBody RegistrationRequest request) {
        Account account = registrationService.register(request);
        return ResponseEntity.created(URI.create("/api/v1/accounts/me")).body(AccountResponse.from(account));
    }

    /** getOwnAccount: any signed-in profile (x-access: signed-in); the account is the token's subject (FR-009). */
    @GetMapping("/me")
    AccountResponse getOwn(@AuthenticationPrincipal Jwt token) {
        return AccountResponse.from(callerAccount(token));
    }

    /** updateOwnAccount: passengers only (x-access: passenger); only the name changes (P-08). */
    @PatchMapping("/me")
    @PreAuthorize("hasRole('PASSENGER')")
    AccountResponse updateOwn(@AuthenticationPrincipal Jwt token, @Valid @RequestBody AccountUpdate update) {
        Account account = callerAccount(token);
        repository.updateName(account.id(), update.name());
        return AccountResponse.from(callerAccount(token));
    }

    /** The account named by the token; a token for an account that does not exist is treated as not signed in. */
    private Account callerAccount(Jwt token) {
        UUID id;
        try {
            id = UUID.fromString(token.getSubject());
        } catch (IllegalArgumentException | NullPointerException invalid) {
            throw new ApiException(ErrorCode.UNAUTHENTICATED);
        }
        return repository.findById(id).orElseThrow(() -> new ApiException(ErrorCode.UNAUTHENTICATED));
    }
}
