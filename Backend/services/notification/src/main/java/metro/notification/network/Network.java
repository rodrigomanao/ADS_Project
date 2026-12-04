package metro.notification.network;

import java.util.Optional;

/** Where the lines, stops and trips that can be followed are known. */
public interface Network {

    /**
     * The copy of a target, empty when it does not exist.
     *
     * @throws NetworkUnavailableException if that cannot be known now
     */
    Optional<TargetCopy> find(TargetKind kind, String targetId);
}
