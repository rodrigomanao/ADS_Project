package metro.ticketing.history;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import metro.ticketing.security.ApiException;
import metro.ticketing.security.ErrorCode;
import metro.ticketing.validation.Attempt;
import metro.ticketing.validation.ValidationDecision;
import metro.ticketing.validation.ValidationRepository;
import metro.ticketing.validation.ValidationResult;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Validation history of a period for staff (011 US1, FR-001 to FR-004; contracts/history-api.yaml). No account
 * identifier is shown (007 A-04).
 */
@RestController
@RequestMapping("/api/v1/staff/history")
public class StaffHistoryController {

    /** Records per page (research H-04). */
    static final int PAGE = 50;

    /** One page "newest first"; {@code before} is the cursor of the next page, null on the last. */
    public record ValidationHistoryPage(LocalDate from, LocalDate to, int accepted, int refused,
            List<ValidationDecision> records, String before) {
    }

    private final ValidationRepository attempts;

    public StaffHistoryController(ValidationRepository attempts) {
        this.attempts = attempts;
    }

    @GetMapping("/validations")
    @PreAuthorize("hasRole('STAFF')")
    public ValidationHistoryPage validations(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String lineId, @RequestParam(required = false) String tripId,
            @RequestParam(required = false) UUID ticketId, @RequestParam(required = false) ValidationResult result,
            @RequestParam(required = false) String before) {
        Period period = Period.of(from, to);
        Cursor cursor = Cursor.decode(before);
        ValidationRepository.PeriodFilter filter = new ValidationRepository.PeriodFilter(period.from(), period.to(),
                blankAsAny(lineId), blankAsAny(tripId), ticketId, result);
        List<Attempt> found = attempts.history(filter, cursor == null ? null : cursor.at(),
                cursor == null ? null : cursor.id(), PAGE + 1);
        ValidationRepository.Totals totals = attempts.totals(filter);
        return new ValidationHistoryPage(period.from(), period.to(), totals.accepted(), totals.refused(),
                page(found), next(found));
    }

    static List<ValidationDecision> page(List<Attempt> found) {
        return found.stream().limit(PAGE).map(attempt -> ValidationDecision.of(attempt, null)).toList();
    }

    static String next(List<Attempt> found) {
        if (found.size() <= PAGE) {
            return null;
        }
        Attempt last = found.get(PAGE - 1);
        return new Cursor(last.decidedAt(), last.id()).encode();
    }

    private static String blankAsAny(String value) {
        if (value == null) {
            return null;
        }
        if (value.length() > 255) {
            throw new ApiException(ErrorCode.INVALID_PARAMETER);
        }
        return value.isBlank() ? null : value;
    }
}
