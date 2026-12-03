package metro.core.disruptions;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.Optional;

/** Lisbon local times and instants (A-01, A-02, P-04). */
final class NetworkTime {

    private static final ZoneId ZONE = ZoneId.of("Europe/Lisbon");

    private NetworkTime() {
    }

    /** Empty when the clock skips this time; the first instant when it happens twice. */
    static Optional<Instant> instantOf(LocalDateTime local) {
        return ZONE.getRules().getValidOffsets(local).isEmpty()
                ? Optional.empty()
                : Optional.of(local.atZone(ZONE).toInstant());
    }

    /**
     * When a trip of this service date is scheduled at this time. A time the clock skips is moved forward
     * by the skipped hour and a repeated one is the first, so a trip running then keeps its duration.
     */
    static Instant scheduled(LocalDate serviceDate, int dayOffset, LocalTime time) {
        return serviceDate.plusDays(dayOffset).atTime(time).atZone(ZONE).toInstant();
    }

    static LocalDate dateOf(Instant instant) {
        return instant.atZone(ZONE).toLocalDate();
    }
}
