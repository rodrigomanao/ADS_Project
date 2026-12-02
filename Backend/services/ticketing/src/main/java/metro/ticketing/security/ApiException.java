package metro.ticketing.security;

/** A business error answered with the structured error body and the status of its {@link ErrorCode}. */
public class ApiException extends RuntimeException {

    private final ErrorCode code;

    public ApiException(ErrorCode code) {
        super(code.defaultMessage());
        this.code = code;
    }

    public ErrorCode code() {
        return code;
    }
}
