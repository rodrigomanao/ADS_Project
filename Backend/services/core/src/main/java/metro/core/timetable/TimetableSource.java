package metro.core.timetable;

/** Provenance of a timetable version; {@code url} may be null for a version defined by staff. */
public record TimetableSource(String documentName, String url) {
}
