package metro.ticketing.security;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/**
 * Structured error body shared by every service (conventions.md): a stable code, a readable message and the
 * correlation id. It never contains tokens or stack traces.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiError(String code, String message, String correlationId, List<FieldMessage> fieldErrors) {

    /** One invalid input field. */
    public record FieldMessage(String field, String message) {
    }

    public static ApiError of(ErrorCode code, String correlationId) {
        return new ApiError(code.name(), code.defaultMessage(), correlationId, null);
    }

    /** The error of an invalid body, with one entry per invalid field when they are known. */
    public static ApiError invalidBody(String correlationId, List<FieldMessage> fields) {
        ErrorCode code = ErrorCode.VALIDATION_FAILED;
        return new ApiError(code.name(), code.defaultMessage(), correlationId, fields.isEmpty() ? null : fields);
    }
}
