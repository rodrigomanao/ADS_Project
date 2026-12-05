package metro.core.security;

import org.springframework.http.HttpStatus;

/** Stable error codes of the structured error body (contracts/access-token.md, section 4; conventions.md). */
public enum ErrorCode {
    UNAUTHENTICATED(HttpStatus.UNAUTHORIZED, "Sign in to perform this operation."),
    INVALID_CREDENTIALS(HttpStatus.UNAUTHORIZED, "Wrong email or password."),
    FORBIDDEN(HttpStatus.FORBIDDEN, "This operation is not allowed for your profile."),
    VALIDATION_FAILED(HttpStatus.BAD_REQUEST, "Some fields are missing or invalid."),
    INVALID_PARAMETER(HttpStatus.BAD_REQUEST, "A parameter is missing or invalid."),
    EMAIL_ALREADY_REGISTERED(HttpStatus.CONFLICT, "This email is already registered."),
    LINE_NOT_FOUND(HttpStatus.NOT_FOUND, "The requested line does not exist."),
    DIRECTION_NOT_FOUND(HttpStatus.NOT_FOUND, "The requested direction does not belong to this line."),
    INVALID_SERVICE_DAY_TYPE(HttpStatus.BAD_REQUEST, "The requested service-day category is not supported."),
    DISRUPTION_NOT_FOUND(HttpStatus.NOT_FOUND, "The requested disruption does not exist."),
    DISRUPTION_REQUEST_REUSED(HttpStatus.CONFLICT, "This request was already used for another disruption."),
    DISRUPTION_ENDED(HttpStatus.CONFLICT, "This disruption has already ended."),
    EFFECTIVE_DATE_NOT_FUTURE(HttpStatus.BAD_REQUEST,
            "A timetable change must start on a later service day; same-day changes are disruptions."),
    INVALID_TIMETABLE(HttpStatus.BAD_REQUEST,
            "Each trip must list stops of this direction in order, with times that do not go backwards."),
    TIMETABLE_VERSION_NOT_FOUND(HttpStatus.NOT_FOUND, "The requested timetable version does not exist."),
    TIMETABLE_VERSION_EXISTS(HttpStatus.CONFLICT, "A timetable version already starts on this date."),
    INVALID_STOP_SEQUENCE(HttpStatus.BAD_REQUEST, "The stop sequence names a stop that does not exist."),
    STOP_TIMES_NOT_INCREASING(HttpStatus.CONFLICT,
            "After this change some trips would have times that go backwards; give them new times first."),
    SERVICE_UNAVAILABLE(HttpStatus.SERVICE_UNAVAILABLE, "Service temporarily unavailable."),
    INTERNAL_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "Unexpected error. Please try again later.");

    private final HttpStatus status;
    private final String defaultMessage;

    ErrorCode(HttpStatus status, String defaultMessage) {
        this.status = status;
        this.defaultMessage = defaultMessage;
    }

    public HttpStatus status() {
        return status;
    }

    public String defaultMessage() {
        return defaultMessage;
    }
}
