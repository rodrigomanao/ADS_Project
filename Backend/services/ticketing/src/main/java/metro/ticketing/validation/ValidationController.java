package metro.ticketing.validation;

import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Validation of the signed-in passenger's own tickets (007 contracts/validation-api.yaml; C-01). A refusal is a
 * recorded decision, not an error (research V-03).
 */
@RestController
@RequestMapping("/api/v1/validations")
public class ValidationController {

    private final ValidationService validations;

    public ValidationController(ValidationService validations) {
        this.validations = validations;
    }

    /** 201 for a new decision, accepted or refused; 200 when the request was already decided (FR-005). */
    @PostMapping
    @PreAuthorize("hasRole('PASSENGER')")
    public ResponseEntity<ValidationDecision> validate(@AuthenticationPrincipal Jwt token,
            @Valid @RequestBody ValidationRequest request) {
        ValidationService.Outcome outcome = validations.validate(UUID.fromString(token.getSubject()), request);
        return ResponseEntity.status(outcome.created() ? HttpStatus.CREATED : HttpStatus.OK)
                .body(ValidationDecision.of(outcome.attempt(), outcome.ticketExpiresAt()));
    }
}
