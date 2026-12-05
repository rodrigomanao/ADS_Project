package metro.notification.history;

import java.time.LocalDate;
import metro.notification.security.ApiException;
import metro.notification.security.ErrorCode;

/** Lisbon days from {@code from} to {@code to}, both included, at most 31 (011 FR-003, research H-04). */
record Period(LocalDate from, LocalDate to) {

    static final int MAX_DAYS = 31;

    static Period of(LocalDate from, LocalDate to) {
        if (from == null || to == null || to.isBefore(from) || to.isAfter(from.plusDays(MAX_DAYS - 1L))) {
            throw new ApiException(ErrorCode.INVALID_PARAMETER);
        }
        return new Period(from, to);
    }
}
