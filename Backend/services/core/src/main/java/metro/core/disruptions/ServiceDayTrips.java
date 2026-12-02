package metro.core.disruptions;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * The trips that run on a service date, read from the tables of 003: the version in force of each line and
 * direction for the category of that date, the same choice as {@code JdbcTimetableRepository}.
 */
@Repository
class ServiceDayTrips {

    private static final String SELECT = """
            SELECT trip.trip_id, trip.line_id, trip.direction_id, stop_time.stop_id, stop_time.local_time,
                stop_time.day_offset
            FROM timetable_version version
            JOIN scheduled_trip trip ON trip.timetable_version_id = version.timetable_version_id
            JOIN scheduled_stop_time stop_time ON stop_time.trip_id = trip.trip_id
            WHERE version.service_day_type = :category
              AND version.effective_from = (
                  SELECT MAX(other.effective_from)
                  FROM timetable_version other
                  WHERE other.line_id = version.line_id
                    AND other.direction_id = version.direction_id
                    AND other.service_day_type = version.service_day_type
                    AND other.effective_from <= :date
                    AND (other.effective_to IS NULL OR other.effective_to >= :date))
            """;
    private static final String ONE_TRIP = "AND trip.trip_id = :tripId\n";
    private static final String ORDER =
            "ORDER BY trip.line_id, trip.direction_id, trip.sequence, trip.trip_id, stop_time.position";

    private final JdbcClient jdbc;

    ServiceDayTrips(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    List<Trip> on(LocalDate date) {
        return read(date, jdbc.sql(SELECT + ORDER));
    }

    /** The trip, if it exists and runs on this date. */
    Optional<Trip> find(LocalDate date, String tripId) {
        return read(date, jdbc.sql(SELECT + ONE_TRIP + ORDER).param("tripId", tripId)).stream().findFirst();
    }

    private static List<Trip> read(LocalDate date, JdbcClient.StatementSpec statement) {
        Map<String, Trip> trips = new LinkedHashMap<>();
        statement.param("category", ServiceDayCalendar.categoryOf(date).name())
                .param("date", date)
                .query(row -> {
                    Trip trip = trips.get(row.getString("trip_id"));
                    if (trip == null) {
                        trip = new Trip(row.getString("trip_id"), row.getString("line_id"),
                                row.getString("direction_id"), new ArrayList<>());
                        trips.put(trip.tripId(), trip);
                    }
                    Instant scheduled = NetworkTime.scheduled(date, row.getInt("day_offset"),
                            row.getObject("local_time", LocalTime.class));
                    trip.calls().add(new Call(row.getString("stop_id"), scheduled));
                });
        return trips.values().stream()
                .map(trip -> new Trip(trip.tripId(), trip.lineId(), trip.directionId(), List.copyOf(trip.calls())))
                .toList();
    }

    /** Calls in the order of the trip. */
    record Trip(String tripId, String lineId, String directionId, List<Call> calls) {
    }

    record Call(String stopId, Instant scheduled) {
    }
}
