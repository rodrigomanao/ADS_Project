package metro.ticketing.security;

import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import tools.jackson.databind.DatabindException;

/** Turns exceptions into the structured error body; messages are fixed per code (as core's). */
@RestControllerAdvice
public class ApiErrorHandler {

    private static final Logger LOG = LoggerFactory.getLogger(ApiErrorHandler.class);

    @ExceptionHandler(ApiException.class)
    ResponseEntity<ApiError> handleApi(ApiException exception, HttpServletRequest request) {
        return respond(exception.code(), request);
    }

    @ExceptionHandler(AccessDeniedException.class)
    ResponseEntity<ApiError> handleForbidden(HttpServletRequest request) {
        return respond(ErrorCode.FORBIDDEN, request);
    }

    @ExceptionHandler(AuthenticationException.class)
    ResponseEntity<ApiError> handleUnauthenticated(HttpServletRequest request) {
        return respond(ErrorCode.UNAUTHENTICATED, request);
    }

    @ExceptionHandler({MissingServletRequestParameterException.class, MethodArgumentTypeMismatchException.class})
    ResponseEntity<ApiError> handleInvalidParameter(HttpServletRequest request) {
        return respond(ErrorCode.INVALID_PARAMETER, request);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ApiError> handleInvalidFields(MethodArgumentNotValidException exception,
            HttpServletRequest request) {
        return invalidBody(request, exception.getBindingResult().getFieldErrors().stream()
                .map(error -> new ApiError.FieldMessage(error.getField(), error.getDefaultMessage()))
                .toList());
    }

    /** Malformed JSON, or a value of the wrong type: the field is named, the value received never is. */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ApiError> handleUnreadableBody(HttpMessageNotReadableException exception,
            HttpServletRequest request) {
        if (exception.getCause() instanceof DatabindException mismatch && !mismatch.getPath().isEmpty()) {
            String field = mismatch.getPath().getLast().getPropertyName();
            if (field != null) {
                return invalidBody(request, List.of(new ApiError.FieldMessage(field, "has an invalid value")));
            }
        }
        return invalidBody(request, List.of());
    }

    @ExceptionHandler(DataAccessResourceFailureException.class)
    ResponseEntity<ApiError> handleServiceUnavailable(HttpServletRequest request) {
        LOG.warn("Ticketing data store unavailable, correlation id {}", CorrelationIdFilter.of(request));
        return respond(ErrorCode.SERVICE_UNAVAILABLE, request);
    }

    /** Framework errors with their own status (404, 405) keep it; anything else is an unexpected error. */
    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiError> handleOther(Exception exception, HttpServletRequest request) {
        if (exception instanceof ErrorResponse framework) {
            String code = framework.getStatusCode().toString().replaceFirst("^\\d+\\s*", "").replace(' ', '_');
            return ResponseEntity.status(framework.getStatusCode())
                    .body(new ApiError(code, code, CorrelationIdFilter.of(request), null));
        }
        LOG.error("Unexpected error, correlation id {} ({})", CorrelationIdFilter.of(request),
                exception.getClass().getName());
        return respond(ErrorCode.INTERNAL_ERROR, request);
    }

    private static ResponseEntity<ApiError> invalidBody(HttpServletRequest request,
            List<ApiError.FieldMessage> fields) {
        return ResponseEntity.status(ErrorCode.VALIDATION_FAILED.status())
                .body(ApiError.invalidBody(CorrelationIdFilter.of(request), fields));
    }

    private static ResponseEntity<ApiError> respond(ErrorCode code, HttpServletRequest request) {
        return ResponseEntity.status(code.status()).body(ApiError.of(code, CorrelationIdFilter.of(request)));
    }
}
