package metro.notification.subscriptions;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import metro.notification.security.ApiException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Which changes the signed-in passenger wants to hear about (notification-api.yaml; FR-007). */
@RestController
@RequestMapping("/api/v1/preferences")
public class PreferenceController {

    /** Body of a change. */
    public record Change(@NotNull(message = "is required") Boolean enabled) {
    }

    private final PreferenceRepository preferences;

    public PreferenceController(PreferenceRepository preferences) {
        this.preferences = preferences;
    }

    @GetMapping
    @PreAuthorize("hasRole('PASSENGER')")
    public List<Preference> own(@AuthenticationPrincipal Jwt token) {
        return preferences.of(UUID.fromString(token.getSubject()));
    }

    @PutMapping("/{changeType}")
    @PreAuthorize("hasRole('PASSENGER')")
    public Preference set(@AuthenticationPrincipal Jwt token, @PathVariable String changeType,
            @Valid @RequestBody Change change) {
        ChangeType type = Arrays.stream(ChangeType.values()).filter(one -> one.name().equals(changeType)).findFirst()
                .orElseThrow(() -> ApiException.invalid("changeType", "has an invalid value"));
        return preferences.set(UUID.fromString(token.getSubject()), type, change.enabled());
    }
}
