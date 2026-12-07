package metro.core.timetable;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * Body of PUT /api/v2/staff/lines/{lineId}/directions/{directionId}/timetables/{serviceDayType}
 * (contracts/network-timetables.md): a new timetable version starting on {@code effectiveFrom}. Staff define the
 * times as they choose; {@code source} is optional (decision of 2026-12-02). Trips are kept in the order given;
 * an empty list publishes a version with no service.
 */
public record TimetableUpdateRequest(
        @NotNull LocalDate effectiveFrom,
        @Valid Source source,
        @NotNull List<@NotNull @Valid Trip> trips) {

    /** Where the times come from, when staff give one: a name, and optionally an address and dates. */
    public record Source(
            @NotBlank @Size(max = 500) String documentName,
            @Size(max = 2000) String url,
            OffsetDateTime documentCreatedAt,
            OffsetDateTime retrievedAt) {
    }

    /** One trip: its stop times in travel order. */
    public record Trip(@NotEmpty List<@NotNull @Valid StopTime> stops) {
    }

    /** The time at one stop; {@code dayOffset} counts days after the service day (after midnight). */
    public record StopTime(@NotBlank @Size(max = 255) String stopId, @NotNull LocalTime scheduledTime,
            @Min(0) int dayOffset) {
    }
}
