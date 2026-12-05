package metro.core.timetable;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Every timetable version of a line, direction and kind of service day, kept by 003 (Q-06), read for the staff history
 * (011 FR-009, research H-08). Read only.
 */
@Repository
public class TimetableVersionHistory {

    /** One version; the source fields are empty for a version defined by staff (V9). */
    public record Version(String timetableVersionId, String lineId, String directionId,
            ServiceDayType serviceDayType, LocalDate effectiveFrom, LocalDate effectiveTo, String sourceDocumentName,
            String sourceUrl, Instant retrievedAt) {

        /** Whether it is the one that applies on this service day. */
        public boolean appliesOn(LocalDate day) {
            return !effectiveFrom.isAfter(day) && (effectiveTo == null || !effectiveTo.isBefore(day));
        }
    }

    private static final String SELECT = """
            SELECT timetable_version_id, line_id, direction_id, service_day_type, effective_from, effective_to,
                source_document_name, source_url, retrieved_at
            FROM timetable_version
            WHERE line_id = :lineId AND direction_id = :directionId AND service_day_type = :serviceDayType""";

    private final JdbcClient jdbc;
    private final JdbcTimetableRepository timetables;

    public TimetableVersionHistory(JdbcClient jdbc, JdbcTimetableRepository timetables) {
        this.jdbc = jdbc;
        this.timetables = timetables;
    }

    /** Newest effective first. */
    public List<Version> versions(String lineId, String directionId, ServiceDayType serviceDayType) {
        return jdbc.sql(SELECT + " ORDER BY effective_from DESC")
                .param("lineId", lineId)
                .param("directionId", directionId)
                .param("serviceDayType", serviceDayType.name())
                .query(TimetableVersionHistory::version).list();
    }

    public Optional<Version> version(String lineId, String directionId, ServiceDayType serviceDayType,
            String versionId) {
        return jdbc.sql(SELECT + " AND timetable_version_id = :versionId")
                .param("lineId", lineId)
                .param("directionId", directionId)
                .param("serviceDayType", serviceDayType.name())
                .param("versionId", versionId)
                .query(TimetableVersionHistory::version).optional();
    }

    public List<ScheduledTrip> trips(String versionId) {
        return timetables.findTrips(versionId);
    }

    private static Version version(ResultSet row, int n) throws SQLException {
        OffsetDateTime retrieved = row.getObject("retrieved_at", OffsetDateTime.class);
        return new Version(row.getString("timetable_version_id"), row.getString("line_id"),
                row.getString("direction_id"), ServiceDayType.valueOf(row.getString("service_day_type")),
                row.getObject("effective_from", LocalDate.class), row.getObject("effective_to", LocalDate.class),
                row.getString("source_document_name"), row.getString("source_url"),
                retrieved == null ? null : retrieved.toInstant());
    }
}
