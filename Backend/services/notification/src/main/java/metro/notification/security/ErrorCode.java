package metro.notification.security;

import org.springframework.http.HttpStatus;

/** Stable error codes of the structured error body (conventions.md; as core's). */
public enum ErrorCode {
    UNAUTHENTICATED(HttpStatus.UNAUTHORIZED, "Sign in to perform this operation."),
    FORBIDDEN(HttpStatus.FORBIDDEN, "This operation is not allowed for your profile."),
    VALIDATION_FAILED(HttpStatus.BAD_REQUEST, "Some fields are missing or invalid."),
    INVALID_PARAMETER(HttpStatus.BAD_REQUEST, "A parameter is missing or invalid."),
    TARGET_NOT_FOUND(HttpStatus.NOT_FOUND, "This line, stop or trip does not exist."),
    NETWORK_UNAVAILABLE(HttpStatus.SERVICE_UNAVAILABLE, "The network data is temporarily unavailable."),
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
