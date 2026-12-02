package metro.ticketing.occupancy;

/**
 * How full a trip is, as passengers see it (TD-04; 008 FR-004): LOW under 50% of capacity, MEDIUM from 50% to 85%
 * inclusive, HIGH over 85%. Integer arithmetic, so the boundaries are exact (with capacity 80: LOW up to 39,
 * MEDIUM 40 to 68, HIGH 69 and above).
 */
public enum OccupancyLevel {
    LOW, MEDIUM, HIGH;

    public static OccupancyLevel of(int boardings, int capacity) {
        if (capacity <= 0) {
            throw new IllegalArgumentException("capacity must be positive");
        }
        long share = 100L * boardings;
        if (share < 50L * capacity) {
            return LOW;
        }
        return share > 85L * capacity ? HIGH : MEDIUM;
    }
}
