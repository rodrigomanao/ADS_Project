package metro.core.security;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/**
 * Structured error body shared by every service (conventions.md): a stable code, a readable message and the
 * correlation id. It never contains passwords, tokens or stack traces (FR-012).
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiError(String code, String message, String correlationId, List<FieldMessage> fieldErrors) {

    /** One invalid input field. */
    public record FieldMessage(String field, String message) {
    }

    public static ApiError of(ErrorCode code, String correlationId) {
        return new ApiError(code.name(), code.defaultMessage(), correlationId, null);
    }
}
