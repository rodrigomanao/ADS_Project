package metro.core.orderedstops;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class OrderedStopsQueryTest {
    @Test
    @DisplayName("RF-02 scenario 1: returns a line's stops in configured order")
    void returnsStopsInConfiguredOrder() {
        StopSequenceRepository repository = lineId -> {
            assertEquals("line-1", lineId);
            // Deliberately unordered repository result; position defines the sequence.
            return List.of(
                    new StopOnLine("stop-c", "C", 3),
                    new StopOnLine("stop-a", "A", 1),
                    new StopOnLine("stop-b", "B", 2));
        };
        OrderedStopsQuery query = new OrderedStopsQuery(repository);

        List<String> actual = query.findStopsForLine("line-1");

        assertEquals(List.of("A", "B", "C"), actual);
    }

    @Test
    @DisplayName("RF-02: uses configured position rather than alphabetical stop names")
    void usesConfiguredPositionInsteadOfAlphabeticalOrder() {
        StopSequenceRepository repository = lineId -> {
            assertEquals("line-2", lineId);
            return List.of(
                    new StopOnLine("stop-alpha", "Alpha", 2),
                    new StopOnLine("stop-zeta", "Zeta", 1),
                    new StopOnLine("stop-mu", "Mu", 3));
        };
        OrderedStopsQuery query = new OrderedStopsQuery(repository);

        List<String> actual = query.findStopsForLine("line-2");

        assertEquals(List.of("Zeta", "Alpha", "Mu"), actual);
    }
}
