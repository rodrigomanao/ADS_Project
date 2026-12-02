package metro.core.disruptions;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

/** 004 T007: Lisbon local times and instants (A-01, A-02, P-04). The clock changes on 2027-03-28 and 2026-10-25. */
class NetworkTimeTest {

    @ParameterizedTest
    @CsvSource({
        "2026-12-03T10:00, 2026-12-03T10:00:00Z",
        "2026-07-01T10:00, 2026-07-01T09:00:00Z",
        "2027-03-28T00:59, 2027-03-28T00:59:00Z",
        "2027-03-28T02:00, 2027-03-28T01:00:00Z",
        // Repeated hour: the first one, still in summer time.
        "2026-10-25T01:00, 2026-10-25T00:00:00Z",
        "2026-10-25T01:59, 2026-10-25T00:59:00Z",
        "2026-10-25T02:00, 2026-10-25T02:00:00Z"
    })
    void instantOfALocalTime(LocalDateTime local, Instant expected) {
        assertThat(NetworkTime.instantOf(local)).contains(expected);
    }

    @ParameterizedTest
    @ValueSource(strings = {"2027-03-28T01:00", "2027-03-28T01:30", "2027-03-28T01:59"})
    void timeThatDoesNotExistHasNoInstant(LocalDateTime local) {
        assertThat(NetworkTime.instantOf(local)).isEmpty();
    }

    @ParameterizedTest
    @CsvSource({
        "2026-12-03, 0, 08:10, 2026-12-03T08:10:00Z",
        "2026-12-03, 1, 00:30, 2026-12-04T00:30:00Z",
        "2026-12-31, 1, 00:05, 2027-01-01T00:05:00Z",
        "2026-07-01, 1, 00:30, 2026-07-01T23:30:00Z",
        // The service day started before the clock changed.
        "2027-03-27, 1, 00:59, 2027-03-28T00:59:00Z",
        "2027-03-27, 1, 01:10, 2027-03-28T01:10:00Z",
        "2026-10-24, 1, 01:10, 2026-10-25T00:10:00Z",
        "2026-10-24, 1, 00:30, 2026-10-24T23:30:00Z",
        "2026-10-25, 0, 08:00, 2026-10-25T08:00:00Z"
    })
    void scheduledInstantCountsFromTheServiceDate(LocalDate date, int dayOffset, LocalTime time, Instant expected) {
        assertThat(NetworkTime.scheduled(date, dayOffset, time)).isEqualTo(expected);
    }

    @Test
    void dateInLisbonMayBeTheNextOne() {
        assertThat(NetworkTime.dateOf(Instant.parse("2026-07-01T23:30:00Z"))).isEqualTo("2026-07-02");
        assertThat(NetworkTime.dateOf(Instant.parse("2026-12-01T23:30:00Z"))).isEqualTo("2026-12-01");
    }
}
