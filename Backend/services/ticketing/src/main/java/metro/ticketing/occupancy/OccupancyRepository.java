package metro.ticketing.occupancy;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The occupancy tables of schema ticketing (data-model.md). */
@Repository
public class OccupancyRepository {

    /** Boardings of one trip on one service day. */
    public record TripCount(String tripId, LocalDate serviceDate, String lineId, String directionId, int boardings,
            int capacity, Instant updatedAt) {
    }

    private final JdbcClient jdbc;

    public OccupancyRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Records that a validation was counted; false when it already was (008 FR-003). */
    public boolean recordValidation(TicketValidated validation, Instant countedAt) {
        return jdbc.sql("""
                        INSERT INTO counted_validation (validation_id, trip_id, service_date, counted_at)
                        VALUES (:validationId, :tripId, :serviceDate, :countedAt)
                        ON CONFLICT (validation_id) DO NOTHING
                        """)
                .param("validationId", validation.validationId())
                .param("tripId", validation.tripId())
                .param("serviceDate", validation.serviceDate())
                .param("countedAt", utc(countedAt))
                .update() == 1;
    }

    /** Adds one boarding to the trip of that service day and returns its new count. */
    public TripCount addBoarding(TicketValidated validation, int capacity, Instant countedAt) {
        return jdbc.sql("""
                        INSERT INTO trip_occupancy
                            (trip_id, service_date, line_id, direction_id, boardings, capacity, updated_at)
                        VALUES (:tripId, :serviceDate, :lineId, :directionId, 1, :capacity, :updatedAt)
                        ON CONFLICT (trip_id, service_date) DO UPDATE
                            SET boardings = trip_occupancy.boardings + 1, updated_at = EXCLUDED.updated_at
                        RETURNING trip_id, service_date, line_id, direction_id, boardings, capacity, updated_at
                        """)
                .param("tripId", validation.tripId())
                .param("serviceDate", validation.serviceDate())
                .param("lineId", validation.lineId())
                .param("directionId", validation.directionId())
                .param("capacity", capacity)
                .param("updatedAt", utc(countedAt))
                .query(OccupancyRepository::count)
                .single();
    }

    /** Trips of a line and direction with at least one boarding on a service day. */
    public List<TripCount> trips(LocalDate serviceDate, String lineId, String directionId) {
        return jdbc.sql("""
                        SELECT trip_id, service_date, line_id, direction_id, boardings, capacity, updated_at
                        FROM trip_occupancy
                        WHERE service_date = :serviceDate AND line_id = :lineId AND direction_id = :directionId
                        ORDER BY trip_id
                        """)
                .param("serviceDate", serviceDate)
                .param("lineId", lineId)
                .param("directionId", directionId)
                .query(OccupancyRepository::count)
                .list();
    }

    /** Counts of the given trips on a service day; trips without boardings are absent. */
    public List<TripCount> tripsById(LocalDate serviceDate, Collection<String> tripIds) {
        if (tripIds.isEmpty()) {
            return List.of();
        }
        return jdbc.sql("""
                        SELECT trip_id, service_date, line_id, direction_id, boardings, capacity, updated_at
                        FROM trip_occupancy
                        WHERE service_date = :serviceDate AND trip_id IN (:tripIds)
                        """)
                .param("serviceDate", serviceDate)
                .param("tripIds", tripIds)
                .query(OccupancyRepository::count)
                .list();
    }

    private static TripCount count(java.sql.ResultSet row, int n) throws java.sql.SQLException {
        return new TripCount(row.getString("trip_id"), row.getObject("service_date", LocalDate.class),
                row.getString("line_id"), row.getString("direction_id"), row.getInt("boardings"),
                row.getInt("capacity"), row.getObject("updated_at", OffsetDateTime.class).toInstant());
    }

    private static OffsetDateTime utc(Instant instant) {
        return OffsetDateTime.ofInstant(instant, ZoneOffset.UTC);
    }
}
