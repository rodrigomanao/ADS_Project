package metro.ticketing.validation;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import metro.ticketing.tickets.TicketTypeCode;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The table {@code validation_attempt} (data-model.md). Nothing is deleted (TD-06, FR-014). */
@Repository
public class ValidationRepository {

    /** Filters of the staff activity (007 FR-011); null means "any". */
    public record Filter(LocalDate serviceDate, String lineId, String tripId, ValidationResult result) {
    }

    /** Totals of the matching attempts, whatever the row limit. */
    public record Totals(int accepted, int refused) {
    }

    private static final String COLUMNS = """
            SELECT id, account_id, validation_request_id, ticket_id, ticket_type, line_id, direction_id, trip_id,
                stop_id, service_date, result, reason, decided_at
            FROM validation_attempt""";

    private final JdbcClient jdbc;

    public ValidationRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** The attempt of a request identifier of an account, if it was decided (FR-005). */
    public Optional<Attempt> findByRequest(UUID accountId, UUID validationRequestId) {
        return jdbc.sql(COLUMNS + " WHERE account_id = :accountId AND validation_request_id = :requestId")
                .param("accountId", accountId)
                .param("requestId", validationRequestId)
                .query(ValidationRepository::attempt).optional();
    }

    /** Stores a decision; false when the account already has a decision for that request identifier. */
    public boolean add(Attempt attempt) {
        return jdbc.sql("""
                        INSERT INTO validation_attempt (id, account_id, validation_request_id, ticket_id, ticket_type,
                            line_id, direction_id, trip_id, stop_id, service_date, result, reason, decided_at)
                        VALUES (:id, :accountId, :requestId, :ticketId, :ticketType, :lineId, :directionId, :tripId,
                            :stopId, :serviceDate, :result, :reason, :decidedAt)
                        ON CONFLICT (account_id, validation_request_id) DO NOTHING
                        """)
                .param("id", attempt.id())
                .param("accountId", attempt.accountId())
                .param("requestId", attempt.validationRequestId())
                .param("ticketId", attempt.ticketId())
                .param("ticketType", attempt.ticketType() == null ? null : attempt.ticketType().name(), Types.VARCHAR)
                .param("lineId", attempt.lineId())
                .param("directionId", attempt.directionId())
                .param("tripId", attempt.tripId())
                .param("stopId", attempt.stopId())
                .param("serviceDate", attempt.serviceDate())
                .param("result", attempt.result().name())
                .param("reason", attempt.reason() == null ? null : attempt.reason().name(), Types.VARCHAR)
                .param("decidedAt", OffsetDateTime.ofInstant(attempt.decidedAt(), ZoneOffset.UTC))
                .update() == 1;
    }

    /** Whether the ticket was already accepted on that trip of that service day (Q-02). */
    public boolean acceptedOnTrip(UUID ticketId, String tripId, LocalDate serviceDate) {
        return jdbc.sql("""
                        SELECT count(*) FROM validation_attempt
                        WHERE ticket_id = :ticketId AND trip_id = :tripId AND service_date = :serviceDate
                            AND result = 'ACCEPTED'
                        """)
                .param("ticketId", ticketId)
                .param("tripId", tripId)
                .param("serviceDate", serviceDate)
                .query(Integer.class).single() > 0;
    }

    /** The attempts matching the filter, newest first, at most {@code limit} (FR-011). */
    public List<Attempt> activity(Filter filter, int limit) {
        Map<String, Object> params = new LinkedHashMap<>();
        String sql = COLUMNS + where(filter, params) + " ORDER BY decided_at DESC, id LIMIT :limit";
        params.put("limit", limit);
        return jdbc.sql(sql).params(params).query(ValidationRepository::attempt).list();
    }

    /** Accepted and refused attempts matching the filter (FR-011). */
    public Totals totals(Filter filter) {
        Map<String, Object> params = new LinkedHashMap<>();
        String sql = "SELECT result, count(*) AS n FROM validation_attempt" + where(filter, params)
                + " GROUP BY result";
        Map<String, Integer> counts = new LinkedHashMap<>();
        jdbc.sql(sql).params(params).query((row, n) -> counts.put(row.getString("result"), row.getInt("n"))).list();
        return new Totals(counts.getOrDefault("ACCEPTED", 0), counts.getOrDefault("REFUSED", 0));
    }

    /** Every attempt naming a ticket, oldest first (FR-012). */
    public List<Attempt> ofTicket(UUID ticketId) {
        return jdbc.sql(COLUMNS + " WHERE ticket_id = :ticketId ORDER BY decided_at, id")
                .param("ticketId", ticketId)
                .query(ValidationRepository::attempt).list();
    }

    private static String where(Filter filter, Map<String, Object> params) {
        StringBuilder where = new StringBuilder(" WHERE service_date = :serviceDate");
        params.put("serviceDate", filter.serviceDate());
        if (filter.lineId() != null) {
            where.append(" AND line_id = :lineId");
            params.put("lineId", filter.lineId());
        }
        if (filter.tripId() != null) {
            where.append(" AND trip_id = :tripId");
            params.put("tripId", filter.tripId());
        }
        if (filter.result() != null) {
            where.append(" AND result = :result");
            params.put("result", filter.result().name());
        }
        return where.toString();
    }

    private static Attempt attempt(ResultSet row, int n) throws SQLException {
        String type = row.getString("ticket_type");
        String reason = row.getString("reason");
        return new Attempt(row.getObject("id", UUID.class), row.getObject("account_id", UUID.class),
                row.getObject("validation_request_id", UUID.class), row.getObject("ticket_id", UUID.class),
                type == null ? null : TicketTypeCode.valueOf(type), row.getString("line_id"),
                row.getString("direction_id"), row.getString("trip_id"), row.getString("stop_id"),
                row.getObject("service_date", LocalDate.class), ValidationResult.valueOf(row.getString("result")),
                reason == null ? null : Reason.valueOf(reason),
                row.getObject("decided_at", OffsetDateTime.class).toInstant());
    }
}
