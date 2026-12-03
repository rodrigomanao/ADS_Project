package metro.core.disruptions;

/** Computed when read, never stored (data-model.md). */
public enum DisruptionState {
    UPCOMING,
    ACTIVE,
    ENDED,
    CLOSED
}
