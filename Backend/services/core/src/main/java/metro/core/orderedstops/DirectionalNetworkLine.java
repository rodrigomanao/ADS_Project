package metro.core.orderedstops;

import java.util.List;

/** A line and its published travel directions. */
public record DirectionalNetworkLine(String id, String designation, List<NetworkDirection> directions) {
}
