package metro.notification.security;

import java.util.List;

/** A business error answered with the structured error body and the status of its {@link ErrorCode}. */
public class ApiException extends RuntimeException {

    private final ErrorCode code;
    private final transient List<ApiError.FieldMessage> fields;

    public ApiException(ErrorCode code) {
        this(code, List.of());
    }

    private ApiException(ErrorCode code, List<ApiError.FieldMessage> fields) {
        super(code.defaultMessage());
        this.code = code;
        this.fields = fields;
    }

    /** A refused value: the field is named, the value received never is. */
    public static ApiException invalid(String field, String message) {
        return new ApiException(ErrorCode.VALIDATION_FAILED, List.of(new ApiError.FieldMessage(field, message)));
    }

    public ErrorCode code() {
        return code;
    }

    public List<ApiError.FieldMessage> fields() {
        return fields;
    }
}
