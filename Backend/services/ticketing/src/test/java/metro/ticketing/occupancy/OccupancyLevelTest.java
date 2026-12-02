package metro.ticketing.occupancy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.api.Test;

/** TD-04 and 008 FR-004, FR-005: the level boundaries with capacity 80. */
class OccupancyLevelTest {

    @ParameterizedTest
    @CsvSource({"0,LOW", "1,LOW", "39,LOW", "40,MEDIUM", "68,MEDIUM", "69,HIGH", "80,HIGH", "81,HIGH", "200,HIGH"})
    void levelWithCapacity80(int boardings, OccupancyLevel expected) {
        assertThat(OccupancyLevel.of(boardings, 80)).isEqualTo(expected);
    }

    @ParameterizedTest
    @CsvSource({"49,LOW", "50,MEDIUM", "85,MEDIUM", "86,HIGH"})
    void exactPercentagesWithCapacity100(int boardings, OccupancyLevel expected) {
        assertThat(OccupancyLevel.of(boardings, 100)).isEqualTo(expected);
    }

    @Test
    void capacityMustBePositive() {
        assertThatThrownBy(() -> OccupancyLevel.of(1, 0)).isInstanceOf(IllegalArgumentException.class);
    }
}
