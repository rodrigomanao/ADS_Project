package metro.ticketing.tickets;

import java.time.Duration;
import java.util.Arrays;
import java.util.Optional;

/** The two ticket types of Q-01. Their validity and permitted trips are fixed (006 FR-001, C-01). */
public enum TicketTypeCode {
    /** One journey; expires 30 days after purchase if unused. */
    SINGLE("THIRTY_DAYS_FROM_PURCHASE", "ONE", Duration.ofDays(30)),
    /** Unlimited journeys for 24 hours from the first validation; no expiry before it (C-03). */
    PASS_24H("TWENTY_FOUR_HOURS_FROM_FIRST_VALIDATION", "UNLIMITED", null);

    private final String validity;
    private final String permittedTrips;
    private final Duration unusedLifetime;

    TicketTypeCode(String validity, String permittedTrips, Duration unusedLifetime) {
        this.validity = validity;
        this.permittedTrips = permittedTrips;
        this.unusedLifetime = unusedLifetime;
    }

    public static Optional<TicketTypeCode> find(String code) {
        return Arrays.stream(values()).filter(type -> type.name().equals(code)).findFirst();
    }

    public String validity() {
        return validity;
    }

    public String permittedTrips() {
        return permittedTrips;
    }

    /** How long an unused ticket lasts after purchase; empty when it does not expire. */
    public Optional<Duration> unusedLifetime() {
        return Optional.ofNullable(unusedLifetime);
    }
}
