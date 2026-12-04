package metro.notification.subscriptions;

import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import metro.notification.network.Network;
import metro.notification.network.NetworkUnavailableException;
import metro.notification.network.TargetCopy;
import metro.notification.network.TargetKind;
import metro.notification.security.ApiException;
import metro.notification.security.ErrorCode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * What a passenger follows (FR-001 to FR-006). Without a transaction on purpose: nothing is held in the database while
 * core is asked, and the unique index decides between simultaneous requests (research P-03, P-04).
 */
@Service
public class SubscriptionService {

    private static final Logger LOG = LoggerFactory.getLogger(SubscriptionService.class);
    private static final int ATTEMPTS = 3;

    /** The active subscription, and whether this request created it. */
    public record Result(Subscription subscription, boolean created) {
    }

    private final SubscriptionRepository repository;
    private final Network network;
    private final Clock clock;

    public SubscriptionService(SubscriptionRepository repository, Network network, Clock clock) {
        this.repository = repository;
        this.network = network;
        this.clock = clock;
    }

    public List<Subscription> active(UUID accountId) {
        return repository.active(accountId);
    }

    public Result subscribe(UUID accountId, TargetKind kind, String targetId) {
        TargetCopy target = null;
        for (int attempt = 0; attempt < ATTEMPTS; attempt++) {
            Optional<Subscription> active = repository.find(accountId, kind, targetId);
            if (active.isPresent()) {
                return new Result(active.get(), false);
            }
            if (target == null) {
                target = check(kind, targetId);
            }
            // Truncated as PostgreSQL stores it, so the first answer equals the repeated ones.
            Subscription subscription = new Subscription(kind, targetId, target.label(),
                    clock.instant().truncatedTo(ChronoUnit.MICROS));
            if (repository.add(accountId, subscription, target)) {
                return new Result(subscription, true);
            }
        }
        Optional<Subscription> active = repository.find(accountId, kind, targetId);
        return new Result(active.orElseThrow(() -> new ApiException(ErrorCode.SERVICE_UNAVAILABLE)), false);
    }

    public void cancel(UUID accountId, TargetKind kind, String targetId) {
        repository.cancel(accountId, kind, targetId, clock.instant());
    }

    private TargetCopy check(TargetKind kind, String targetId) {
        try {
            return network.find(kind, targetId).orElseThrow(() -> new ApiException(ErrorCode.TARGET_NOT_FOUND));
        } catch (NetworkUnavailableException e) {
            LOG.warn("A subscription could not be checked with core: {}", e.getMessage());
            throw new ApiException(ErrorCode.NETWORK_UNAVAILABLE);
        }
    }
}
