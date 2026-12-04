package metro.ticketing.validation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;
import metro.ticketing.occupancy.TripCatalogue;
import metro.ticketing.occupancy.TripCatalogue.ScheduledStop;
import metro.ticketing.occupancy.TripCatalogue.ScheduledTrip;
import org.junit.jupiter.api.Test;

/** 007 T009: the service day of a validation (FR-008, A-07, research V-06). */
class ServiceDayResolverTest {

    private static final ScheduledTrip DAY_TRIP = new ScheduledTrip("t-day", List.of(
            new ScheduledStop("s-a", LocalTime.of(9, 50), 0), new ScheduledStop("s-b", LocalTime.of(10, 20), 0)));
    private static final ScheduledTrip LATE_TRIP = new ScheduledTrip("t-late", List.of(
            new ScheduledStop("s-a", LocalTime.of(23, 50), 0), new ScheduledStop("s-b", LocalTime.of(0, 20), 1)));

    private final TripCatalogue trips = mock(TripCatalogue.class);
    private final ServiceDayResolver resolver = new ServiceDayResolver(trips);

    @Test
    void aDayTripIsOfTodayInPortugal() {
        when(trips.trip(anyString(), anyString(), any(), anyString())).thenReturn(Optional.of(DAY_TRIP));

        ServiceDayResolver.Resolved resolved =
                resolver.resolve("line-1", "outbound", "t-day", Instant.parse("2026-12-03T10:00:00Z"));

        assertThat(resolved.serviceDate()).isEqualTo(LocalDate.of(2026, 12, 3));
        assertThat(resolved.trip()).contains(DAY_TRIP);
    }

    @Test
    void portugueseSummerTimeDecidesTheDate() {
        when(trips.trip(anyString(), anyString(), any(), anyString())).thenReturn(Optional.of(DAY_TRIP));

        // 23:30 UTC on 30 June is 00:30 on 1 July in Lisbon.
        ServiceDayResolver.Resolved resolved =
                resolver.resolve("line-1", "outbound", "t-day", Instant.parse("2026-06-30T23:30:00Z"));

        assertThat(resolved.serviceDate()).isEqualTo(LocalDate.of(2026, 7, 1));
    }

    @Test
    void aTripAfterMidnightKeepsTheDayItStartedUntilItsLastStop() {
        when(trips.trip(anyString(), anyString(), any(), anyString())).thenReturn(Optional.of(LATE_TRIP));

        assertThat(resolver.resolve("l", "d", "t-late", Instant.parse("2026-12-04T00:10:00Z")).serviceDate())
                .isEqualTo(LocalDate.of(2026, 12, 3));
        assertThat(resolver.resolve("l", "d", "t-late", Instant.parse("2026-12-04T00:20:00Z")).serviceDate())
                .isEqualTo(LocalDate.of(2026, 12, 3));
        assertThat(resolver.resolve("l", "d", "t-late", Instant.parse("2026-12-04T00:21:00Z")).serviceDate())
                .isEqualTo(LocalDate.of(2026, 12, 4));
    }

    @Test
    void aTripNotScheduledHasNoTrip() {
        when(trips.trip(anyString(), anyString(), any(), anyString())).thenReturn(Optional.empty());

        ServiceDayResolver.Resolved resolved =
                resolver.resolve("line-1", "outbound", "nope", Instant.parse("2026-12-03T10:00:00Z"));

        assertThat(resolved.serviceDate()).isEqualTo(LocalDate.of(2026, 12, 3));
        assertThat(resolved.trip()).isEmpty();
    }
}
