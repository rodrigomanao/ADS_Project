package metro.core.orderedstops;

/** A stop association in a line's configured sequence. */
public record StopOnLine(String stopId, String stopName, int position) {
}
