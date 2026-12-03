package metro.notification.inbox;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Clock;
import java.util.List;
import java.util.UUID;
import metro.notification.security.ApiException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * The inbox of the signed-in passenger (notification-api.yaml; P-09). The account is always the subject of the token;
 * identifiers of others are ignored, as those that do not exist (FR-020).
 */
@RestController
@RequestMapping("/api/v1/notifications")
public class InboxController {

    private static final int PAGE = 50;

    /** Newest first; {@code more} tells whether there are older ones. */
    public record Page(List<Notification> notifications, boolean more) {
    }

    /** How many are not read. */
    public record Unread(int unread) {
    }

    /** Body of a marking. */
    public record Marking(@NotNull(message = "is required")
            @Size(min = 1, max = 100, message = "must have between 1 and 100 identifiers")
            List<@NotNull(message = "is required") Long> notificationIds) {
    }

    private final InboxRepository inbox;
    private final Clock clock;

    InboxController(InboxRepository inbox, Clock clock) {
        this.inbox = inbox;
        this.clock = clock;
    }

    @GetMapping
    @PreAuthorize("hasRole('PASSENGER')")
    public Page own(@AuthenticationPrincipal Jwt token, @RequestParam(required = false) String before) {
        List<Notification> found = inbox.page(account(token), before(before), PAGE + 1);
        boolean more = found.size() > PAGE;
        return new Page(more ? found.subList(0, PAGE) : found, more);
    }

    @GetMapping("/unread-count")
    @PreAuthorize("hasRole('PASSENGER')")
    public Unread unread(@AuthenticationPrincipal Jwt token) {
        return new Unread(inbox.unread(account(token)));
    }

    /** Safe to repeat: only the first reading time is kept (FR-017, FR-018). */
    @PostMapping("/read")
    @PreAuthorize("hasRole('PASSENGER')")
    public Unread markRead(@AuthenticationPrincipal Jwt token, @Valid @RequestBody Marking marking) {
        inbox.markRead(account(token), marking.notificationIds(), clock.instant());
        return new Unread(inbox.unread(account(token)));
    }

    private static UUID account(Jwt token) {
        return UUID.fromString(token.getSubject());
    }

    /** A whole number from 1 on, or null when it is not given. */
    private static Long before(String value) {
        if (value == null) {
            return null;
        }
        try {
            if (value.matches("[1-9][0-9]*")) {
                return Long.valueOf(value);
            }
        } catch (NumberFormatException e) {
            throw ApiException.invalid("before", "has an invalid value"); // too large
        }
        throw ApiException.invalid("before", "has an invalid value");
    }
}
