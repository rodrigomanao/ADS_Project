package metro.notification.subscriptions;

import java.util.List;
import java.util.UUID;
import metro.notification.network.TargetKind;
import metro.notification.security.ApiException;
import metro.notification.security.ErrorCode;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Subscriptions of the signed-in passenger (notification-api.yaml). The account is always the subject of the token, and
 * a subscription is addressed by its target, so nobody reaches another passenger's (research P-02).
 */
@RestController
@RequestMapping("/api/v1/subscriptions")
public class SubscriptionController {

    private static final int TARGET_LENGTH = 255;

    private final SubscriptionService subscriptions;

    public SubscriptionController(SubscriptionService subscriptions) {
        this.subscriptions = subscriptions;
    }

    @GetMapping
    @PreAuthorize("hasRole('PASSENGER')")
    public List<Subscription> own(@AuthenticationPrincipal Jwt token) {
        return subscriptions.active(UUID.fromString(token.getSubject()));
    }

    /** 201 when it is created, 200 when it already existed (FR-001 to FR-004). */
    @PutMapping("/{kind}/{targetId}")
    @PreAuthorize("hasRole('PASSENGER')")
    public ResponseEntity<Subscription> subscribe(@AuthenticationPrincipal Jwt token, @PathVariable String kind,
            @PathVariable String targetId) {
        TargetKind target = kind(kind);
        if (targetId.length() > TARGET_LENGTH) {
            throw new ApiException(ErrorCode.TARGET_NOT_FOUND);
        }
        SubscriptionService.Result result =
                subscriptions.subscribe(UUID.fromString(token.getSubject()), target, targetId);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK)
                .body(result.subscription());
    }

    /** Safe to repeat (FR-005). */
    @DeleteMapping("/{kind}/{targetId}")
    @PreAuthorize("hasRole('PASSENGER')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(@AuthenticationPrincipal Jwt token, @PathVariable String kind, @PathVariable String targetId) {
        TargetKind target = kind(kind);
        if (targetId.length() <= TARGET_LENGTH) {
            subscriptions.cancel(UUID.fromString(token.getSubject()), target, targetId);
        }
    }

    private static TargetKind kind(String path) {
        return switch (path) {
            case "lines" -> TargetKind.LINE;
            case "stops" -> TargetKind.STOP;
            case "trips" -> TargetKind.TRIP;
            default -> throw ApiException.invalid("kind", "has an invalid value");
        };
    }
}
