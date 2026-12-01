package metro.core.orderedstops;

/** A stop in one direction's configured sequence. */
public record StopOnDirection(String stopId, String stopName, int position) {
}
