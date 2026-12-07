package metro.core.disruptions;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.OptBoolean;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import metro.core.security.ApiError;
import metro.core.security.ApiException;

/**
 * A request to record a disruption (disruptions-api.yaml); times are Lisbon time without zone (P-04), so one
 * with a zone is refused instead of read without it.
 */
record NewDisruption(UUID requestId, DisruptionType type, DisruptionScope scope, String lineId, String tripId,
        @JsonFormat(lenient = OptBoolean.FALSE) LocalDate serviceDate, String stopId,
        @JsonFormat(lenient = OptBoolean.FALSE) LocalDateTime periodStart,
        @JsonFormat(lenient = OptBoolean.FALSE) LocalDateTime periodEnd,
        Integer delayMinutes, List<String> affectedStopIds, String notice) {

    private static final int MAX_DELAY = 180;
    private static final int MAX_NOTICE = 500;
    /** Line, trip and stop ids are VARCHAR(255) columns (V1, V4, V8). */
    private static final int MAX_ID = 255;
    private static final int MAX_YEAR = 9999;

    /**
     * The form that is stored and compared: the notice trimmed, an empty one absent, the stops sorted and without
     * repetitions, the times with the precision the database keeps.
     */
    NewDisruption normalised() {
        String text = notice == null || notice.isBlank() ? null : notice.strip();
        List<String> stops = affectedStopIds == null ? List.of() : affectedStopIds;
        if (stops.stream().noneMatch(Objects::isNull)) {
            stops = stops.stream().distinct().sorted().toList();
        }
        return new NewDisruption(requestId, type, scope, lineId, tripId, serviceDate, stopId, micros(periodStart),
                micros(periodEnd), delayMinutes, stops, text);
    }

    /** The checks that depend only on the content (P-05, step 1), on the normalised form: every wrong field. */
    void check() {
        List<ApiError.FieldMessage> errors = new ArrayList<>();
        require(errors, "requestId", requestId != null);
        require(errors, "type", type != null);
        require(errors, "scope", scope != null);
        if (type != null && scope != null && !scopeBelongs()) {
            error(errors, "scope", "does not apply to this type");
        }
        if (errors.isEmpty()) {
            checkScope(errors);
            checkPeriod(errors);
            checkDetails(errors);
        }
        if (!errors.isEmpty()) {
            throw new ApiException(errors);
        }
    }

    Optional<Instant> start() {
        return NetworkTime.instantOf(periodStart);
    }

    Optional<Instant> end() {
        return NetworkTime.instantOf(periodEnd);
    }

    /** Whether the first disruption of this key had the same content (P-05). */
    boolean sameContentAs(Disruption first) {
        return type == first.type() && scope == first.scope()
                && (scope != DisruptionScope.LINE || lineId.equals(first.lineId()))
                && Objects.equals(tripId, first.tripId())
                && Objects.equals(serviceDate, first.serviceDate())
                && Objects.equals(stopId, first.stopId())
                && Objects.equals(periodStart, first.localStart())
                && Objects.equals(periodEnd, first.localEnd())
                && Objects.equals(delayMinutes, first.delayMinutes())
                && affectedStopIds.equals(first.affectedStopIds())
                && Objects.equals(notice, first.notice());
    }

    private boolean scopeBelongs() {
        return (type == DisruptionType.STOP) == (scope == DisruptionScope.STOP);
    }

    private void checkScope(List<ApiError.FieldMessage> errors) {
        checkText(errors, "lineId", lineId, scope == DisruptionScope.LINE);
        checkText(errors, "tripId", tripId, scope == DisruptionScope.TRIP);
        checkText(errors, "stopId", stopId, scope == DisruptionScope.STOP);
        if (checkPresence(errors, "serviceDate", serviceDate, scope == DisruptionScope.TRIP)
                && outOfRange(serviceDate.getYear())) {
            error(errors, "serviceDate", "has an invalid value");
        }
    }

    private void checkPeriod(List<ApiError.FieldMessage> errors) {
        boolean belongs = scope != DisruptionScope.TRIP;
        boolean startOk = checkTime(errors, "periodStart", periodStart, belongs);
        boolean endOk = checkTime(errors, "periodEnd", periodEnd, belongs);
        if (startOk && endOk && !end().orElseThrow().isAfter(start().orElseThrow())) {
            error(errors, "periodEnd", "must be after the start");
        }
    }

    private void checkDetails(List<ApiError.FieldMessage> errors) {
        if (checkPresence(errors, "delayMinutes", delayMinutes, type == DisruptionType.DELAY)
                && (delayMinutes < 1 || delayMinutes > MAX_DELAY)) {
            error(errors, "delayMinutes", "must be between 1 and " + MAX_DELAY);
        }
        if (notice == null) {
            require(errors, "notice", type != DisruptionType.DIVERSION);
        } else if (!storable(notice)) {
            error(errors, "notice", "has an invalid value");
        } else if (notice.codePointCount(0, notice.length()) > MAX_NOTICE) {
            error(errors, "notice", "must have at most " + MAX_NOTICE + " characters");
        }
        List<String> stops = affectedStopIds.isEmpty() ? null : affectedStopIds;
        if (checkPresence(errors, "affectedStopIds", stops, type == DisruptionType.DIVERSION)
                && !stops.stream().allMatch(stop -> stop != null && storableId(stop))) {
            error(errors, "affectedStopIds", "has an invalid value");
        }
    }

    private static void checkText(List<ApiError.FieldMessage> errors, String field, String value, boolean belongs) {
        if (checkPresence(errors, field, value == null || value.isBlank() ? null : value, belongs)
                && !storableId(value)) {
            error(errors, field, "has an invalid value");
        }
    }

    private static boolean checkTime(List<ApiError.FieldMessage> errors, String field, LocalDateTime value,
            boolean belongs) {
        if (!checkPresence(errors, field, value, belongs)) {
            return false;
        }
        if (outOfRange(value.getYear())) {
            error(errors, field, "has an invalid value");
            return false;
        }
        if (NetworkTime.instantOf(value).isEmpty()) {
            error(errors, field, "does not exist on this date: the clock changes");
            return false;
        }
        return true;
    }

    /** True when the value belongs and is there, so it can be judged. */
    private static boolean checkPresence(List<ApiError.FieldMessage> errors, String field, Object value,
            boolean belongs) {
        if (belongs) {
            require(errors, field, value != null);
        } else if (value != null) {
            error(errors, field, "does not apply to this type and scope");
        }
        return belongs && value != null;
    }

    /** The database stores neither a null character nor half of a character. */
    private static boolean storable(String text) {
        return text.indexOf('\0') < 0 && StandardCharsets.UTF_8.newEncoder().canEncode(text);
    }

    /** A storable id that fits its VARCHAR(255) column. */
    private static boolean storableId(String text) {
        return storable(text) && text.codePointCount(0, text.length()) <= MAX_ID;
    }

    private static boolean outOfRange(int year) {
        return year < 1 || year > MAX_YEAR;
    }

    private static LocalDateTime micros(LocalDateTime time) {
        return time == null ? null : time.truncatedTo(ChronoUnit.MICROS);
    }

    private static void require(List<ApiError.FieldMessage> errors, String field, boolean present) {
        if (!present) {
            error(errors, field, "is required");
        }
    }

    private static void error(List<ApiError.FieldMessage> errors, String field, String message) {
        errors.add(new ApiError.FieldMessage(field, message));
    }
}
