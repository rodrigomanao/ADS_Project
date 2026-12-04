package metro.core.timetable;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * The D-5 rule (spec FR-008; decision of the feature owner of 2026-12-03, to be confirmed by the team).
 *
 * <p>A <em>shared stretch</em> of another direction is a run of two or more of its stops whose consecutive stops are
 * also consecutive on the edited direction before the change, all forwards or all backwards. When the edited
 * direction changes the order of a stretch's stops, or removes some of them, the stretch takes their new order
 * (reversed for a backwards stretch) without the removed ones. Stops outside every stretch, and new stops, never
 * reach another direction. A direction that lists one stop twice is left as it is (open question O-03).
 */
final class StopSequencePropagation {

    private StopSequencePropagation() {
    }

    /**
     * The other direction's sequence after the edited direction changed from {@code before} to {@code after};
     * {@code other} itself when nothing applies.
     */
    static List<String> propagate(List<String> before, List<String> after, List<String> other) {
        if (hasRepeat(before) || hasRepeat(after) || hasRepeat(other)) {
            return other;
        }
        Map<String, Integer> index = new HashMap<>();
        for (int position = 0; position < before.size(); position++) {
            index.put(before.get(position), position);
        }

        List<String> result = new ArrayList<>(other.size());
        int start = 0;
        while (start < other.size()) {
            int end = start;
            int orientation = 0;
            while (end + 1 < other.size()) {
                Integer from = index.get(other.get(end));
                Integer to = index.get(other.get(end + 1));
                if (from == null || to == null) {
                    break;
                }
                int step = to - from;
                if (Math.abs(step) != 1 || orientation != 0 && step != orientation) {
                    break;
                }
                orientation = step;
                end++;
            }
            if (end == start) {
                result.add(other.get(start));
            } else {
                Set<String> stretch = new HashSet<>(other.subList(start, end + 1));
                List<String> reordered = new ArrayList<>(after.stream().filter(stretch::contains).toList());
                if (orientation < 0) {
                    Collections.reverse(reordered);
                }
                result.addAll(reordered);
            }
            start = end + 1;
        }
        return result;
    }

    private static boolean hasRepeat(List<String> stops) {
        return new HashSet<>(stops).size() != stops.size();
    }
}
