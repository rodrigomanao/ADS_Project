package metro.core.security;

import java.util.List;

/** A business error answered with the structured error body and the status of its {@link ErrorCode}. */
public class ApiException extends RuntimeException {

    private final ErrorCode code;
    private final transient List<ApiError.FieldMessage> fieldErrors;

    public ApiException(ErrorCode code) {
        super(code.defaultMessage());
        this.code = code;
        this.fieldErrors = null;
    }

    /** {@code VALIDATION_FAILED} with the wrong fields, for rules the bean validation cannot check. */
    public ApiException(List<ApiError.FieldMessage> fieldErrors) {
        super(ErrorCode.VALIDATION_FAILED.defaultMessage());
        this.code = ErrorCode.VALIDATION_FAILED;
        this.fieldErrors = List.copyOf(fieldErrors);
    }

    /** The wrong fields, or null when the error is not about fields. */
    public List<ApiError.FieldMessage> fieldErrors() {
        return fieldErrors;
    }

    public ErrorCode code() {
        return code;
    }
}
