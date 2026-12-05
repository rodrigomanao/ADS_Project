package metro.notification.inbox;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import java.time.Instant;
import java.util.UUID;

/**
 * A notification of the inbox (notification-api.yaml), with what it kept when the change was processed. {@code readAt}
 * was added by 011 (FR-012) and is left out while it is not read, so an unread notification is answered as before.
 */
public record Notification(long id, UUID changeId, @JsonUnwrapped Content content, Instant receivedAt, boolean read,
        @JsonInclude(JsonInclude.Include.NON_NULL) Instant readAt) {
}
