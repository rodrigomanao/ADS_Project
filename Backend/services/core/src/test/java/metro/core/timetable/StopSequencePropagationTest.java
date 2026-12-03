package metro.core.timetable;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * The D-5 rule (spec FR-008, T029): a change of order, or a removal, inside a stretch that another direction shares
 * (the same consecutive stops, forwards or backwards) is applied to that direction; nothing else is.
 */
class StopSequencePropagationTest {

    private static List<String> propagate(List<String> before, List<String> after, List<String> other) {
        return StopSequencePropagation.propagate(before, after, other);
    }

    @Test
    void aSwapInsideASharedStretchIsAppliedToTheOtherDirection() {
        assertThat(propagate(List.of("a", "b", "c", "d"), List.of("a", "c", "b", "d"),
                List.of("x", "b", "c", "d", "y")))
                .containsExactly("x", "c", "b", "d", "y");
    }

    @Test
    void aReverseStretchTakesTheReversedOrder() {
        assertThat(propagate(List.of("a", "b", "c", "d"), List.of("a", "c", "b", "d"), List.of("d", "c", "b", "a")))
                .containsExactly("d", "b", "c", "a");
    }

    @Test
    void aRemovalInsideASharedStretchIsApplied() {
        assertThat(propagate(List.of("a", "b", "c"), List.of("a", "c"), List.of("a", "b", "c", "z")))
                .containsExactly("a", "c", "z");
        assertThat(propagate(List.of("a", "b", "c"), List.of("a", "c"), List.of("c", "b", "a")))
                .containsExactly("c", "a");
    }

    @Test
    void aStopOfOneLineOnlyChangesNothingElsewhere() {
        // "m" is only on the edited direction; moving it does not change the order of a, b, c.
        assertThat(propagate(List.of("a", "b", "m", "c"), List.of("m", "a", "b", "c"), List.of("a", "b", "x", "c")))
                .containsExactly("a", "b", "x", "c");
        // Removing a stop that the other direction serves alone (not consecutive with shared stops) changes nothing.
        assertThat(propagate(List.of("a", "x", "c"), List.of("a", "c"), List.of("x", "q")))
                .containsExactly("x", "q");
    }

    @Test
    void aNewStopIsNotAddedToOtherDirections() {
        assertThat(propagate(List.of("a", "b", "c"), List.of("a", "new:1", "b", "c"), List.of("a", "b", "c")))
                .containsExactly("a", "b", "c");
    }

    @Test
    void stopsThatAreNotConsecutiveOnTheEditedDirectionAreNotAStretch() {
        // a and c are both served, but not one after the other on the edited direction.
        assertThat(propagate(List.of("a", "b", "c"), List.of("c", "b", "a"), List.of("a", "c")))
                .containsExactly("a", "c");
    }

    @Test
    void aStopMovedOutOfAStretchKeepsItsOrderAmongTheStretchStops() {
        assertThat(propagate(List.of("a", "b", "c", "d", "e"), List.of("a", "c", "d", "e", "b"),
                List.of("a", "b", "c")))
                .containsExactly("a", "c", "b");
    }

    @Test
    void aDirectionWithARepeatedStopIsLeftOut() {
        assertThat(propagate(List.of("a", "b", "c"), List.of("b", "a", "c"), List.of("a", "b", "a")))
                .containsExactly("a", "b", "a");
        assertThat(propagate(List.of("a", "b", "a"), List.of("b", "a", "a"), List.of("a", "b")))
                .containsExactly("a", "b");
    }

    @Test
    void anUnchangedOrderChangesNothing() {
        assertThat(propagate(List.of("a", "b", "c"), List.of("a", "b", "c"), List.of("c", "b", "a")))
                .containsExactly("c", "b", "a");
    }
}
