package metro.notification.history;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.Base64;
import java.util.UUID;
import metro.notification.security.ApiException;
import metro.notification.security.ErrorCode;

/** Where a page "newest first" stopped (research H-04); opaque to the client. */
record Cursor(Instant at, UUID id) {

    private static final int MAX_LENGTH = 200;

    String encode() {
        String plain = at + "|" + id;
        return Base64.getUrlEncoder().withoutPadding().encodeToString(plain.getBytes(StandardCharsets.UTF_8));
    }

    /** Null when no cursor was given; INVALID_PARAMETER when it cannot be read. */
    static Cursor decode(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        if (value.length() > MAX_LENGTH) {
            throw new ApiException(ErrorCode.INVALID_PARAMETER);
        }
        try {
            String plain = new String(Base64.getUrlDecoder().decode(value), StandardCharsets.UTF_8);
            int bar = plain.indexOf('|');
            if (bar < 0) {
                throw new ApiException(ErrorCode.INVALID_PARAMETER);
            }
            return new Cursor(Instant.parse(plain.substring(0, bar)), UUID.fromString(plain.substring(bar + 1)));
        } catch (IllegalArgumentException | DateTimeParseException invalid) {
            throw new ApiException(ErrorCode.INVALID_PARAMETER);
        }
    }
}
