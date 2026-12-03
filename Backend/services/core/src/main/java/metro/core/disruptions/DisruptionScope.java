package metro.core.disruptions;

/** What the disruption applies to: a line, a trip on one service day, or a stop (FR-002). */
public enum DisruptionScope {
    LINE,
    TRIP,
    STOP
}
