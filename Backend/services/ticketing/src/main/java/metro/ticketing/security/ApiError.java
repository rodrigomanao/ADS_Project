package metro.ticketing.security;

/**
 * Structured error body shared by every service (conventions.md): a stable code, a readable message and the
 * correlation id. It never contains tokens or stack traces.
 */
public record ApiError(String code, String message, String correlationId) {

    public static ApiError of(ErrorCode code, String correlationId) {
        return new ApiError(code.name(), code.defaultMessage(), correlationId);
    }
}
