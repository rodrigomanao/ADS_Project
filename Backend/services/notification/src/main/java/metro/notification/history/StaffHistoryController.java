package metro.notification.history;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import metro.notification.network.TargetKind;
import metro.notification.security.ApiException;
import metro.notification.security.ErrorCode;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Subscriptions and notifications for the staff history, as counts only (011 US4, FR-007, FR-008, C-02;
 * contracts/history-api.yaml).
 */
@RestController
@RequestMapping("/api/v1/staff/history")
@PreAuthorize("hasRole('STAFF')")
public class StaffHistoryController {

    static final int PAGE = 50;
    private static final ZoneId LISBON = ZoneId.of("Europe/Lisbon");

    /** One page of processed changes; {@code before} is the cursor of the next page, null on the last. */
    public record Changes(List<HistoryRepository.Change> records, String before) {
    }

    /** Subscription counts of one target. */
    public record SubscriptionCounts(TargetKind kind, String targetId, int active, int cancelled,
            List<HistoryRepository.Day> days) {
    }

    private final HistoryRepository history;

    StaffHistoryController(HistoryRepository history) {
        this.history = history;
    }

    @GetMapping("/changes")
    public Changes changes(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String before) {
        Period period = Period.of(from, to);
        List<HistoryRepository.Change> found = history.changes(
                period.from().atTime(LocalTime.MIDNIGHT).atZone(LISBON).toInstant(),
                period.to().plusDays(1).atTime(LocalTime.MIDNIGHT).atZone(LISBON).toInstant(),
                Cursor.decode(before), PAGE + 1);
        String next = null;
        if (found.size() > PAGE) {
            HistoryRepository.Change last = found.get(PAGE - 1);
            next = new Cursor(last.processedAt(), last.changeId()).encode();
            found = found.subList(0, PAGE);
        }
        return new Changes(found, next);
    }

    @GetMapping("/subscriptions")
    public SubscriptionCounts subscriptions(@RequestParam(required = false) TargetKind kind,
            @RequestParam(required = false) String targetId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        if (kind == null || targetId == null || targetId.isBlank() || targetId.length() > 255) {
            throw new ApiException(ErrorCode.INVALID_PARAMETER);
        }
        Period period = Period.of(from, to);
        return new SubscriptionCounts(kind, targetId, history.active(kind.name(), targetId),
                history.cancelled(kind.name(), targetId),
                history.days(kind.name(), targetId, period.from(), period.to()));
    }
}
