package metro.notification.inbox;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import java.time.Instant;
import java.util.UUID;

/** A notification of the inbox (notification-api.yaml), with what it kept when the change was processed. */
public record Notification(long id, UUID changeId, @JsonUnwrapped Content content, Instant receivedAt, boolean read) {
}
