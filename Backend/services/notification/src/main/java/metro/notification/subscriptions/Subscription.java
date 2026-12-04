package metro.notification.subscriptions;

import java.time.Instant;
import metro.notification.network.TargetKind;

/** An active subscription as its owner sees it (notification-api.yaml). */
public record Subscription(TargetKind kind, String targetId, String label, Instant createdAt) {
}
