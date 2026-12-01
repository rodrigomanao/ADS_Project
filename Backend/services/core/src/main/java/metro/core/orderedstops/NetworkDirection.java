package metro.core.orderedstops;

/** One published travel direction of a network line. */
public record NetworkDirection(String directionId, String originLabel, String destinationLabel) {
}
