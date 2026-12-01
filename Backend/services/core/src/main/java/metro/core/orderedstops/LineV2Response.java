package metro.core.orderedstops;

import java.util.List;

/** Public v2 line response, including its available travel directions. */
public record LineV2Response(String lineId, String designation, List<NetworkDirection> directions) {
}
