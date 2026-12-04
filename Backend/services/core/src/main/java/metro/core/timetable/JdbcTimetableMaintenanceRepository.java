package metro.core.timetable;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** JDBC writes for staff maintenance of stop sequences and timetable versions (feature 003, US3). */
@Repository
public class JdbcTimetableMaintenanceRepository {

    private final JdbcClient jdbc;
    private final JdbcTemplate jdbcTemplate;

    public JdbcTimetableMaintenanceRepository(JdbcClient jdbc, JdbcTemplate jdbcTemplate) {
        this.jdbc = jdbc;
        this.jdbcTemplate = jdbcTemplate;
    }

    /**
     * Makes staff changes run one at a time, until the end of the transaction: every direction, because a change of
     * stops may reach any of them, and in order, so that two changes never wait for each other. Reading is not locked.
     */
    public void lockDirections() {
        jdbc.sql("SELECT direction_id FROM network_direction ORDER BY line_id, direction_id FOR UPDATE")
                .query(String.class)
                .list();
    }

    /** The configured stop identifiers of a direction, indexed by position minus one. */
    public List<String> findStopSequence(String lineId, String directionId) {
        return jdbc.sql("""
                        SELECT stop_id FROM stop_on_direction
                        WHERE line_id = :lineId AND direction_id = :directionId
                        ORDER BY position
                        """)
                .param("lineId", lineId)
                .param("directionId", directionId)
                .query(String.class)
                .list();
    }

    /** Every direction's stop identifiers in order, by line and direction. */
    public Map<DirectionKey, List<String>> findAllSequences() {
        Map<DirectionKey, List<String>> sequences = new LinkedHashMap<>();
        jdbc.sql("""
                        SELECT line_id, direction_id, stop_id FROM stop_on_direction
                        ORDER BY line_id, direction_id, position
                        """)
                .query((row, number) -> {
                    sequences.computeIfAbsent(
                                    new DirectionKey(row.getString("line_id"), row.getString("direction_id")),
                                    key -> new java.util.ArrayList<>())
                            .add(row.getString("stop_id"));
                    return null;
                })
                .list();
        return sequences;
    }

    public Map<String, String> findStopNames(Set<String> stopIds) {
        Map<String, String> names = new java.util.HashMap<>();
        if (stopIds.isEmpty()) {
            return names;
        }
        jdbc.sql("SELECT id, name FROM network_stop WHERE id IN (:stopIds)")
                .param("stopIds", stopIds)
                .query((row, number) -> names.put(row.getString("id"), row.getString("name")))
                .list();
        return names;
    }

    /** Version, service day and effective date of each trip. */
    public Map<String, TripInfo> findTrips(Set<String> tripIds) {
        Map<String, TripInfo> trips = new java.util.HashMap<>();
        if (tripIds.isEmpty()) {
            return trips;
        }
        jdbc.sql("""
                        SELECT t.trip_id, t.timetable_version_id, v.service_day_type, v.effective_from
                        FROM scheduled_trip t JOIN timetable_version v
                          ON v.timetable_version_id = t.timetable_version_id
                        WHERE t.trip_id IN (:tripIds)
                        """)
                .param("tripIds", tripIds)
                .query((row, number) -> trips.put(row.getString("trip_id"), new TripInfo(
                        row.getString("timetable_version_id"),
                        ServiceDayType.valueOf(row.getString("service_day_type")),
                        row.getObject("effective_from", LocalDate.class))))
                .list();
        return trips;
    }

    public Set<String> findExistingStops(Set<String> stopIds) {
        if (stopIds.isEmpty()) {
            return Set.of();
        }
        return jdbc.sql("SELECT id FROM network_stop WHERE id IN (:stopIds)")
                .param("stopIds", stopIds)
                .query(String.class)
                .set();
    }

    /** Every stop time of the direction, over all its timetable versions. */
    public List<PositionedStopTime> findStopTimes(String lineId, String directionId) {
        return jdbc.sql("""
                        SELECT trip_id, position, stop_id, local_time, day_offset FROM scheduled_stop_time
                        WHERE line_id = :lineId AND direction_id = :directionId
                        """)
                .param("lineId", lineId)
                .param("directionId", directionId)
                .query((row, number) -> new PositionedStopTime(row.getString("trip_id"), row.getInt("position"),
                        row.getString("stop_id"), row.getTime("local_time").toLocalTime(), row.getInt("day_offset")))
                .list();
    }

    public void createStop(String stopId, String name) {
        jdbc.sql("INSERT INTO network_stop (id, name) VALUES (:id, :name)")
                .param("id", stopId)
                .param("name", name)
                .update();
    }

    public void renameStop(String stopId, String name) {
        jdbc.sql("UPDATE network_stop SET name = :name WHERE id = :id")
                .param("id", stopId)
                .param("name", name)
                .update();
    }

    /**
     * Replaces the direction's sequence. Stop times refer to (position, stop) of the sequence, so they are removed
     * first and inserted again with the positions the caller mapped to the new sequence.
     */
    public void replaceStopSequence(String lineId, String directionId, List<String> stopIds,
            List<PositionedStopTime> remappedStopTimes) {
        jdbc.sql("DELETE FROM scheduled_stop_time WHERE line_id = :lineId AND direction_id = :directionId")
                .param("lineId", lineId)
                .param("directionId", directionId)
                .update();
        jdbc.sql("DELETE FROM stop_on_direction WHERE line_id = :lineId AND direction_id = :directionId")
                .param("lineId", lineId)
                .param("directionId", directionId)
                .update();
        for (int index = 0; index < stopIds.size(); index++) {
            jdbc.sql("""
                            INSERT INTO stop_on_direction (line_id, direction_id, position, stop_id)
                            VALUES (:lineId, :directionId, :position, :stopId)
                            """)
                    .param("lineId", lineId)
                    .param("directionId", directionId)
                    .param("position", index + 1)
                    .param("stopId", stopIds.get(index))
                    .update();
        }
        insertStopTimes(lineId, directionId, remappedStopTimes);
        jdbc.sql("""
                        DELETE FROM scheduled_trip
                        WHERE line_id = :lineId AND direction_id = :directionId
                          AND NOT EXISTS (
                              SELECT 1 FROM scheduled_stop_time
                              WHERE scheduled_stop_time.trip_id = scheduled_trip.trip_id)
                        """)
                .param("lineId", lineId)
                .param("directionId", directionId)
                .update();
    }

    public boolean existsVersionStartingOn(
            String lineId, String directionId, ServiceDayType serviceDayType, LocalDate effectiveFrom) {
        return jdbc.sql("""
                        SELECT EXISTS (
                            SELECT 1 FROM timetable_version
                            WHERE line_id = :lineId AND direction_id = :directionId
                              AND service_day_type = :serviceDayType AND effective_from = :effectiveFrom)
                        """)
                .param("lineId", lineId)
                .param("directionId", directionId)
                .param("serviceDayType", serviceDayType.name())
                .param("effectiveFrom", effectiveFrom)
                .query(Boolean.class)
                .single();
    }

    public void insertVersion(String versionId, String lineId, String directionId, ServiceDayType serviceDayType,
            TimetableUpdateRequest.Source source, LocalDate effectiveFrom) {
        boolean hasSource = source != null;
        jdbc.sql("""
                        INSERT INTO timetable_version (
                            timetable_version_id, line_id, direction_id, service_day_type, source_url,
                            source_document_name, source_document_created_at, retrieved_at, effective_from
                        ) VALUES (
                            :versionId, :lineId, :directionId, :serviceDayType, :url,
                            :documentName, :documentCreatedAt, :retrievedAt, :effectiveFrom)
                        """)
                .param("versionId", versionId)
                .param("lineId", lineId)
                .param("directionId", directionId)
                .param("serviceDayType", serviceDayType.name())
                .param("url", hasSource ? blankToNull(source.url()) : null, java.sql.Types.VARCHAR)
                .param("documentName", hasSource ? source.documentName() : null, java.sql.Types.VARCHAR)
                .param("documentCreatedAt", hasSource ? source.documentCreatedAt() : null,
                        java.sql.Types.TIMESTAMP_WITH_TIMEZONE)
                .param("retrievedAt", hasSource ? source.retrievedAt() : null, java.sql.Types.TIMESTAMP_WITH_TIMEZONE)
                .param("effectiveFrom", effectiveFrom)
                .update();
    }

    public void insertTrip(String tripId, String versionId, String lineId, String directionId, int sequence,
            List<PositionedStopTime> stopTimes) {
        jdbc.sql("""
                        INSERT INTO scheduled_trip (trip_id, timetable_version_id, line_id, direction_id, sequence)
                        VALUES (:tripId, :versionId, :lineId, :directionId, :sequence)
                        """)
                .param("tripId", tripId)
                .param("versionId", versionId)
                .param("lineId", lineId)
                .param("directionId", directionId)
                .param("sequence", sequence)
                .update();
        insertStopTimes(lineId, directionId, stopTimes);
    }

    private void insertStopTimes(String lineId, String directionId, List<PositionedStopTime> stopTimes) {
        if (stopTimes.isEmpty()) {
            return;
        }
        jdbcTemplate.batchUpdate("""
                        INSERT INTO scheduled_stop_time (
                            trip_id, line_id, direction_id, position, stop_id, local_time, day_offset
                        ) VALUES (?, ?, ?, ?, ?, ?, ?)
                        """, stopTimes, 500, (statement, stopTime) -> {
                    statement.setString(1, stopTime.tripId());
                    statement.setString(2, lineId);
                    statement.setString(3, directionId);
                    statement.setInt(4, stopTime.position());
                    statement.setString(5, stopTime.stopId());
                    statement.setTime(6, java.sql.Time.valueOf(stopTime.localTime()));
                    statement.setInt(7, stopTime.dayOffset());
                });
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    /** A line direction. */
    public record DirectionKey(String lineId, String directionId) {
    }

    /** Where a trip belongs. */
    public record TripInfo(String timetableVersionId, ServiceDayType serviceDayType, LocalDate effectiveFrom) {
    }

    /** A stop time resolved to its position in the direction's sequence. */
    public record PositionedStopTime(String tripId, int position, String stopId, LocalTime localTime, int dayOffset) {

        public PositionedStopTime at(int newPosition) {
            return new PositionedStopTime(tripId, newPosition, stopId, localTime, dayOffset);
        }

        public PositionedStopTime withTime(LocalTime newTime, int newDayOffset) {
            return new PositionedStopTime(tripId, position, stopId, newTime, newDayOffset);
        }
    }
}
