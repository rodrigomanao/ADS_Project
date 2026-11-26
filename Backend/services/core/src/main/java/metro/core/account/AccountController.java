package metro.core.account;

import jakarta.validation.Valid;
import java.net.URI;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Account endpoints of contracts/accounts-api.yaml. */
@RestController
@RequestMapping("/api/v1/accounts")
public class AccountController {

    private final RegistrationService registrationService;

    public AccountController(RegistrationService registrationService) {
        this.registrationService = registrationService;
    }

    /** registerPassenger: public (x-access: public). */
    @PostMapping
    ResponseEntity<AccountResponse> register(@Valid @RequestBody RegistrationRequest request) {
        Account account = registrationService.register(request);
        return ResponseEntity.created(URI.create("/api/v1/accounts/me")).body(AccountResponse.from(account));
    }
}
