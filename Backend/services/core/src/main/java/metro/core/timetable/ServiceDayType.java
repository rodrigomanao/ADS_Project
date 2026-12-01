package metro.core.timetable;

import metro.core.security.ApiException;
import metro.core.security.ErrorCode;

/** Service-day categories published by Metro Mondego. */
public enum ServiceDayType {
    WEEKDAY,
    SATURDAY,
    SUNDAY_OR_HOLIDAY;

    public static ServiceDayType parse(String value) {
        try {
            return valueOf(value);
        } catch (IllegalArgumentException exception) {
            throw new ApiException(ErrorCode.INVALID_SERVICE_DAY_TYPE);
        }
    }
}
