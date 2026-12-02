package metro.core.security;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import tools.jackson.core.JacksonException;

/**
 * Turns exceptions into the structured error body (contracts/access-token.md, section 4). Messages are fixed per
 * code, so passwords, tokens and stack traces never reach the client (FR-012).
 */
@RestControllerAdvice
public class ApiErrorHandler {

    private static final Logger LOG = LoggerFactory.getLogger(ApiErrorHandler.class);

    @ExceptionHandler(ApiException.class)
    ResponseEntity<ApiError> handleApi(ApiException exception, HttpServletRequest request) {
        return respond(exception.code(), request, exception.fieldErrors());
    }

    /** A valid token whose profile may not run this operation (@PreAuthorize); must not fall into the 500 handler. */
    @ExceptionHandler(AccessDeniedException.class)
    ResponseEntity<ApiError> handleForbidden(HttpServletRequest request) {
        return respond(ErrorCode.FORBIDDEN, request);
    }

    @ExceptionHandler(AuthenticationException.class)
    ResponseEntity<ApiError> handleUnauthenticated(HttpServletRequest request) {
        return respond(ErrorCode.UNAUTHENTICATED, request);
    }

    @ExceptionHandler(DataAccessResourceFailureException.class)
    ResponseEntity<ApiError> handleServiceUnavailable(
            DataAccessResourceFailureException exception, HttpServletRequest request) {
        LOG.warn("Core data store unavailable, correlation id {}", CorrelationIdFilter.of(request), exception);
        return respond(ErrorCode.SERVICE_UNAVAILABLE, request);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ApiError> handleInvalidFields(MethodArgumentNotValidException exception,
            HttpServletRequest request) {
        List<ApiError.FieldMessage> fields = exception.getBindingResult().getFieldErrors().stream()
                .map(error -> new ApiError.FieldMessage(error.getField(), error.getDefaultMessage()))
                .toList();
        return respond(ErrorCode.VALIDATION_FAILED, request, fields);
    }

    /** Malformed JSON, or a value of the wrong type: the field is named, the value received never is. */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ApiError> handleUnreadableBody(HttpMessageNotReadableException exception,
            HttpServletRequest request) {
        if (exception.getCause() instanceof JacksonException mismatch && !mismatch.getPath().isEmpty()) {
            return invalidValue(mismatch.getPath().getFirst().getPropertyName(), request);
        }
        return respond(ErrorCode.VALIDATION_FAILED, request);
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<ApiError> handleWrongParameter(MethodArgumentTypeMismatchException exception,
            HttpServletRequest request) {
        return invalidValue(exception.getName(), request);
    }

    /**
     * Framework errors that carry their own status (for example 404 no handler, 405 wrong method) keep it, with
     * the structured body; anything else is an unexpected error.
     */
    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiError> handleOther(Exception exception, HttpServletRequest request) {
        if (exception instanceof ErrorResponse framework) {
            HttpStatusCode status = framework.getStatusCode();
            String code = status.toString().replaceFirst("^\\d+\\s*", "").replace(' ', '_');
            String title = framework.getBody().getTitle();
            return ResponseEntity.status(status)
                    .body(new ApiError(code, title != null ? title : code, CorrelationIdFilter.of(request), null));
        }
        LOG.error("Unexpected error, correlation id {}{}{}", CorrelationIdFilter.of(request),
                System.lineSeparator(), withoutMessages(exception));
        return respond(ErrorCode.INTERNAL_ERROR, request);
    }

    /**
     * The exception chain as types and stack frames only. Exception messages are left out because they can carry
     * passwords, tokens or connection details (FR-012; T029).
     */
    static String withoutMessages(Throwable exception) {
        StringBuilder text = new StringBuilder();
        Set<Throwable> seen = Collections.newSetFromMap(new IdentityHashMap<>());
        for (Throwable current = exception; current != null && seen.add(current); current = current.getCause()) {
            if (current != exception) {
                text.append("Caused by: ");
            }
            text.append(current.getClass().getName()).append(System.lineSeparator());
            for (StackTraceElement frame : current.getStackTrace()) {
                text.append("\tat ").append(frame).append(System.lineSeparator());
            }
        }
        return text.toString();
    }

    private static ResponseEntity<ApiError> invalidValue(String field, HttpServletRequest request) {
        return respond(ErrorCode.VALIDATION_FAILED, request,
                field == null ? null : List.of(new ApiError.FieldMessage(field, "has an invalid value")));
    }

    private static ResponseEntity<ApiError> respond(ErrorCode code, HttpServletRequest request) {
        return respond(code, request, null);
    }

    private static ResponseEntity<ApiError> respond(ErrorCode code, HttpServletRequest request,
            List<ApiError.FieldMessage> fields) {
        return ResponseEntity.status(code.status())
                .body(new ApiError(code.name(), code.defaultMessage(), CorrelationIdFilter.of(request), fields));
    }
}
