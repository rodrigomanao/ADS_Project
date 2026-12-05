package metro.core.timetable;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** JDBC access to versioned timetable data owned by core. */
@Repository
public class JdbcTimetableRepository implements TimetableRepository {

    private final JdbcClient jdbc;

    public JdbcTimetableRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<TimetableSnapshot> findEffective(
            String lineId, String directionId, ServiceDayType serviceDayType, LocalDate serviceDate) {
        Optional<TimetableVersionRow> version = jdbc.sql("""
                        SELECT timetable_version_id, source_document_name, source_url
                        FROM timetable_version
                        WHERE line_id = :lineId
                          AND direction_id = :directionId
                          AND service_day_type = :serviceDayType
                          AND effective_from <= :serviceDate
                          AND (effective_to IS NULL OR effective_to >= :serviceDate)
                        ORDER BY effective_from DESC
                        LIMIT 1
                        """)
                .param("lineId", lineId)
                .param("directionId", directionId)
                .param("serviceDayType", serviceDayType.name())
                .param("serviceDate", serviceDate)
                .query(JdbcTimetableRepository::mapVersion)
                .optional();

        if (version.isEmpty()) {
            return Optional.empty();
        }
        TimetableVersionRow selected = version.orElseThrow();
        TimetableSource source = selected.documentName() == null
                ? null
                : new TimetableSource(selected.documentName(), selected.url());
        return Optional.of(new TimetableSnapshot(source, findTrips(selected.versionId())));
    }

    /** The trips of a version with their stop times, in order (also used by 011 for past versions). */
    List<ScheduledTrip> findTrips(String versionId) {
        List<TripStopRow> rows = jdbc.sql("""
                        SELECT scheduled_trip.trip_id, scheduled_stop_time.stop_id,
                               network_stop.name AS stop_name, scheduled_stop_time.local_time,
                               scheduled_stop_time.day_offset
                        FROM scheduled_trip
                        LEFT JOIN scheduled_stop_time ON scheduled_stop_time.trip_id = scheduled_trip.trip_id
                        LEFT JOIN network_stop ON network_stop.id = scheduled_stop_time.stop_id
                        WHERE scheduled_trip.timetable_version_id = :versionId
                        ORDER BY scheduled_trip.sequence, scheduled_stop_time.position
                        """)
                .param("versionId", versionId)
                .query(JdbcTimetableRepository::mapTripStop)
                .list();

        Map<String, TripBuilder> trips = new LinkedHashMap<>();
        for (TripStopRow row : rows) {
            TripBuilder trip = trips.computeIfAbsent(row.tripId(), TripBuilder::new);
            if (row.stopId() != null) {
                trip.stops().add(new ScheduledStopTime(
                        row.stopId(), row.stopName(), row.localTime(), row.dayOffset()));
            }
        }
        return trips.values().stream()
                .map(trip -> new ScheduledTrip(trip.tripId(), List.copyOf(trip.stops())))
                .toList();
    }

    private static TimetableVersionRow mapVersion(ResultSet row, int rowNumber) throws SQLException {
        return new TimetableVersionRow(
                row.getString("timetable_version_id"),
                row.getString("source_document_name"),
                row.getString("source_url"));
    }

    private static TripStopRow mapTripStop(ResultSet row, int rowNumber) throws SQLException {
        String stopId = row.getString("stop_id");
        LocalTime localTime = null;
        int dayOffset = 0;
        if (stopId != null) {
            localTime = row.getTime("local_time").toLocalTime();
            dayOffset = row.getInt("day_offset");
        }
        return new TripStopRow(row.getString("trip_id"), stopId, row.getString("stop_name"), localTime, dayOffset);
    }

    private record TimetableVersionRow(String versionId, String documentName, String url) {
    }

    private record TripStopRow(String tripId, String stopId, String stopName, LocalTime localTime, int dayOffset) {
    }

    private static final class TripBuilder {
        private final String tripId;
        private final List<ScheduledStopTime> stops = new ArrayList<>();

        private TripBuilder(String tripId) {
            this.tripId = tripId;
        }

        private String tripId() {
            return tripId;
        }

        private List<ScheduledStopTime> stops() {
            return stops;
        }
    }
}
