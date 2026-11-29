package metro.core.orderedstops;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.List;
import java.util.Map;
import metro.core.security.ApiException;
import metro.core.security.ErrorCode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class OrderedStopsQueryTest {

    @Test
    @DisplayName("RF-02 scenario 1: returns a line's stops in configured order")
    void returnsStopsInConfiguredOrder() {
        OrderedStopsQuery query = new OrderedStopsQuery(repository(Map.of("line-1", List.of(
                new StopOnLine("stop-c", "C", 3),
                new StopOnLine("stop-a", "A", 1),
                new StopOnLine("stop-b", "B", 2)))));

        List<StopOnLine> actual = query.findStopsForLine("line-1");

        assertEquals(List.of("stop-a", "stop-b", "stop-c"), actual.stream().map(StopOnLine::stopId).toList());
    }

    @Test
    @DisplayName("RF-02: uses configured position rather than alphabetical stop names")
    void usesConfiguredPositionInsteadOfAlphabeticalOrder() {
        OrderedStopsQuery query = new OrderedStopsQuery(repository(Map.of("line-2", List.of(
                new StopOnLine("stop-alpha", "Alpha", 2),
                new StopOnLine("stop-zeta", "Zeta", 1),
                new StopOnLine("stop-mu", "Mu", 3)))));

        List<StopOnLine> actual = query.findStopsForLine("line-2");

        assertEquals(List.of("Zeta", "Alpha", "Mu"), actual.stream().map(StopOnLine::stopName).toList());
    }

    @Test
    @DisplayName("RF-02 edge case: returns the one configured stop")
    void returnsOneStop() {
        OrderedStopsQuery query = new OrderedStopsQuery(repository(Map.of("line-single", List.of(
                new StopOnLine("stop-only", "Only stop", 7)))));

        assertEquals(List.of("Only stop"),
                query.findStopsForLine("line-single").stream().map(StopOnLine::stopName).toList());
    }

    @Test
    @DisplayName("RF-02: keeps each line's stop sequence separate")
    void returnsStopsForTheSelectedLine() {
        OrderedStopsQuery query = new OrderedStopsQuery(repository(Map.of(
                "line-1", List.of(new StopOnLine("stop-a", "A", 1), new StopOnLine("stop-b", "B", 2)),
                "line-2", List.of(new StopOnLine("stop-c", "C", 1)))));

        assertEquals(List.of("A", "B"),
                query.findStopsForLine("line-1").stream().map(StopOnLine::stopName).toList());
        assertEquals(List.of("C"),
                query.findStopsForLine("line-2").stream().map(StopOnLine::stopName).toList());
    }

    @Test
    @DisplayName("An existing line with no stops returns an empty sequence")
    void existingLineCanHaveNoStops() {
        OrderedStopsQuery query = new OrderedStopsQuery(repository(Map.of("line-empty", List.of())));

        assertEquals(List.of(), query.findStopsForLine("line-empty"));
    }

    @Test
    @DisplayName("An unknown line is not inferred from an empty stop list")
    void unknownLineHasItsOwnError() {
        OrderedStopsQuery query = new OrderedStopsQuery(repository(Map.of("line-empty", List.of())));

        ApiException error = assertThrows(ApiException.class, () -> query.findStopsForLine("line-missing"));

        assertEquals(ErrorCode.LINE_NOT_FOUND, error.code());
    }

    private static NetworkRepository repository(Map<String, List<StopOnLine>> sequences) {
        return new NetworkRepository() {
            @Override
            public List<NetworkLine> findAllLines() {
                return sequences.keySet().stream().map(id -> new NetworkLine(id, id)).toList();
            }

            @Override
            public boolean existsLine(String lineId) {
                return sequences.containsKey(lineId);
            }

            @Override
            public List<StopOnLine> findByLineId(String lineId) {
                return sequences.getOrDefault(lineId, List.of());
            }
        };
    }
}
