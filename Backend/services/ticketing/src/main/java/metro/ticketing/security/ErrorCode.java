package metro.ticketing.security;

import org.springframework.http.HttpStatus;

/** Stable error codes of the structured error body (conventions.md; as core's). */
public enum ErrorCode {
    UNAUTHENTICATED(HttpStatus.UNAUTHORIZED, "Sign in to perform this operation."),
    FORBIDDEN(HttpStatus.FORBIDDEN, "This operation is not allowed for your profile."),
    INVALID_PARAMETER(HttpStatus.BAD_REQUEST, "A parameter is missing or invalid."),
    VALIDATION_FAILED(HttpStatus.BAD_REQUEST, "Some fields are missing or invalid."),
    TICKET_TYPE_NOT_FOUND(HttpStatus.NOT_FOUND, "This ticket type does not exist."),
    TICKET_TYPE_NOT_ON_SALE(HttpStatus.CONFLICT, "This ticket type is not on sale."),
    PRICE_CHANGED(HttpStatus.CONFLICT, "The price of this ticket type has changed."),
    PURCHASE_REQUEST_REUSED(HttpStatus.CONFLICT, "This purchase request was already used for another purchase."),
    TICKET_TYPE_CHANGED(HttpStatus.CONFLICT, "This ticket type was changed meanwhile."),
    TICKET_NOT_FOUND(HttpStatus.NOT_FOUND, "This ticket does not exist."),
    VALIDATION_REQUEST_REUSED(HttpStatus.CONFLICT,
            "This validation request was already used for another ticket, trip or stop."),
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
