package metro.ticketing.history;

import java.time.LocalDate;
import metro.ticketing.security.ApiException;
import metro.ticketing.security.ErrorCode;

/**
 * Service days from {@code from} to {@code to}, both included, at most 31 of them (011 FR-003, research H-04).
 */
public record Period(LocalDate from, LocalDate to) {

    /** Most service days in one consultation (011 A-03). */
    public static final int MAX_DAYS = 31;

    /** Refuses a missing, reversed or too long period with INVALID_PARAMETER. */
    public static Period of(LocalDate from, LocalDate to) {
        if (from == null || to == null || to.isBefore(from) || to.isAfter(from.plusDays(MAX_DAYS - 1L))) {
            throw new ApiException(ErrorCode.INVALID_PARAMETER);
        }
        return new Period(from, to);
    }
}
