package metro.notification.inbox;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import metro.notification.inbox.Matching.Followed;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Turns a disruption into one notification for each affected passenger, once (FR-008 to FR-013; P-05). */
@Service
public class Processing {

    private final InboxRepository inbox;
    private final Clock clock;

    Processing(InboxRepository inbox, Clock clock) {
        this.inbox = inbox;
        this.clock = clock;
    }

    /** False when the disruption was already processed, by this event or by another. */
    @Transactional
    public boolean process(UUID eventId, Disruption disruption) {
        Instant now = clock.instant();
        if (!inbox.claim(disruption.id(), eventId, now)) {
            return false;
        }
        inbox.followers(disruption).forEach((accountId, all) -> {
            List<Followed> matched = all.stream().filter(one -> Matching.matches(disruption, one)).toList();
            if (!matched.isEmpty()) {
                inbox.add(accountId, disruption.id(), Content.of(disruption, matched), now);
            }
        });
        return true;
    }
}
