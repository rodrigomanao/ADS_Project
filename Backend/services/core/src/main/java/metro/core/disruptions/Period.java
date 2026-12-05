package metro.core.disruptions;

import java.time.LocalDate;
import metro.core.security.ApiException;
import metro.core.security.ErrorCode;

/** Lisbon service days from {@code from} to {@code to}, both included, at most 31 (011 FR-003, research H-04). */
record Period(LocalDate from, LocalDate to) {

    static final int MAX_DAYS = 31;

    /** Both are required together; a reversed or longer period is INVALID_PARAMETER. */
    static Period of(LocalDate from, LocalDate to) {
        if (from == null || to == null || to.isBefore(from) || to.isAfter(from.plusDays(MAX_DAYS - 1L))) {
            throw new ApiException(ErrorCode.INVALID_PARAMETER);
        }
        return new Period(from, to);
    }
}
