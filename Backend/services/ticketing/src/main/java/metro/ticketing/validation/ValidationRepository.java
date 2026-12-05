package metro.ticketing.validation;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Instant;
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

    /**
     * Filters of the staff history (011 FR-001 to FR-004): service days from {@code from} to {@code to}, included;
     * null means "any".
     */
    public record PeriodFilter(LocalDate from, LocalDate to, String lineId, String tripId, UUID ticketId,
            ValidationResult result) {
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

    /**
     * The attempts matching the filter, newest first, older than ({@code beforeAt}, {@code beforeId}) when given, at
     * most {@code limit} (011 FR-001, research H-04).
     */
    public List<Attempt> history(PeriodFilter filter, Instant beforeAt, UUID beforeId, int limit) {
        Map<String, Object> params = new LinkedHashMap<>();
        StringBuilder sql = new StringBuilder(COLUMNS).append(where(filter, params));
        sql.append(before(beforeAt, beforeId, params));
        sql.append(" ORDER BY decided_at DESC, id DESC LIMIT :limit");
        params.put("limit", limit);
        return jdbc.sql(sql.toString()).params(params).query(ValidationRepository::attempt).list();
    }

    /** Accepted and refused attempts matching the filter (011 FR-004). */
    public Totals totals(PeriodFilter filter) {
        Map<String, Object> params = new LinkedHashMap<>();
        return totals("SELECT result, count(*) AS n FROM validation_attempt" + where(filter, params)
                + " GROUP BY result", params);
    }

    /** The attempts of an account, accepted and refused, newest first, paged as {@link #history} (011 FR-011). */
    public List<Attempt> ofAccount(UUID accountId, Instant beforeAt, UUID beforeId, int limit) {
        Map<String, Object> params = new LinkedHashMap<>();
        params.put("accountId", accountId);
        String sql = COLUMNS + " WHERE account_id = :accountId" + before(beforeAt, beforeId, params)
                + " ORDER BY decided_at DESC, id DESC LIMIT :limit";
        params.put("limit", limit);
        return jdbc.sql(sql).params(params).query(ValidationRepository::attempt).list();
    }

    private Totals totals(String sql, Map<String, Object> params) {
        Map<String, Integer> counts = new LinkedHashMap<>();
        jdbc.sql(sql).params(params).query((row, n) -> counts.put(row.getString("result"), row.getInt("n"))).list();
        return new Totals(counts.getOrDefault("ACCEPTED", 0), counts.getOrDefault("REFUSED", 0));
    }

    private static String before(Instant beforeAt, UUID beforeId, Map<String, Object> params) {
        if (beforeAt == null) {
            return "";
        }
        params.put("beforeAt", OffsetDateTime.ofInstant(beforeAt, ZoneOffset.UTC));
        params.put("beforeId", beforeId);
        return " AND (decided_at < :beforeAt OR (decided_at = :beforeAt AND id < :beforeId))";
    }

    private static String where(PeriodFilter filter, Map<String, Object> params) {
        StringBuilder where = new StringBuilder(" WHERE service_date BETWEEN :from AND :to");
        params.put("from", filter.from());
        params.put("to", filter.to());
        if (filter.lineId() != null) {
            where.append(" AND line_id = :lineId");
            params.put("lineId", filter.lineId());
        }
        if (filter.tripId() != null) {
            where.append(" AND trip_id = :tripId");
            params.put("tripId", filter.tripId());
        }
        if (filter.ticketId() != null) {
            where.append(" AND ticket_id = :ticketId");
            params.put("ticketId", filter.ticketId());
        }
        if (filter.result() != null) {
            where.append(" AND result = :result");
            params.put("result", filter.result().name());
        }
        return where.toString();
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
