package metro.notification.subscriptions;

/** Whether a passenger wants to hear about a kind of change. */
public record Preference(ChangeType changeType, boolean enabled) {
}
