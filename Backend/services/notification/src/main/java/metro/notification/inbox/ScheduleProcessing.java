package metro.notification.inbox;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import metro.notification.inbox.Matching.Followed;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Turns a timetable change into one notification for each affected passenger, once (FR-024 to FR-026; P-11). */
@Service
public class ScheduleProcessing {

    private final InboxRepository inbox;
    private final Clock clock;

    ScheduleProcessing(InboxRepository inbox, Clock clock) {
        this.inbox = inbox;
        this.clock = clock;
    }

    /** False when the change was already processed, by this event or by another. */
    @Transactional
    public boolean process(UUID eventId, ScheduleChange change) {
        Instant now = clock.instant();
        if (!inbox.claim(change.id(), eventId, now)) {
            return false;
        }
        inbox.store(change);
        inbox.followersOf(change).forEach((accountId, all) -> {
            List<Followed> matched = all.stream().filter(one -> Matching.matches(change, one)).toList();
            if (!matched.isEmpty()) {
                inbox.add(accountId, change.id(), Content.of(change, matched), now);
            }
        });
        return true;
    }
}
