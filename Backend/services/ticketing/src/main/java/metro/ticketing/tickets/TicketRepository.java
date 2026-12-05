package metro.ticketing.tickets;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The tables {@code ticket} and {@code ticket_state_change} (006 data-model.md). Nothing is deleted (TD-06). */
@Repository
public class TicketRepository {

    private static final String SELECT = """
            SELECT id, account_id, purchase_request_id, type_code, type_name, conditions,
                price_paid_cents, status, purchased_at, expires_at
            FROM ticket""";

    /** A stored change of state ({@code ACTIVE} or {@code USED}) of a ticket (006 data-model.md). */
    public record StateChange(UUID ticketId, String status, Instant at) {
    }

    private static final String STATE_CHANGES = """
            SELECT c.ticket_id, c.status, c.changed_at FROM ticket_state_change c""";

    private final JdbcClient jdbc;

    public TicketRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** The ticket of a purchase request of an account, if it was confirmed. */
    public Optional<Ticket> findByRequest(UUID accountId, UUID purchaseRequestId) {
        return jdbc.sql("""
                        SELECT id, account_id, purchase_request_id, type_code, type_name, conditions,
                            price_paid_cents, status, purchased_at, expires_at
                        FROM ticket WHERE account_id = :accountId AND purchase_request_id = :requestId
                        """)
                .param("accountId", accountId)
                .param("requestId", purchaseRequestId)
                .query(TicketRepository::ticket).optional();
    }

    /** All tickets of an account, newest first (FR-009, FR-010). */
    public List<Ticket> ofAccount(UUID accountId) {
        return jdbc.sql("""
                        SELECT id, account_id, purchase_request_id, type_code, type_name, conditions,
                            price_paid_cents, status, purchased_at, expires_at
                        FROM ticket WHERE account_id = :accountId ORDER BY purchased_at DESC, id
                        """)
                .param("accountId", accountId)
                .query(TicketRepository::ticket).list();
    }

    /** A ticket of an account, or empty when it does not exist or belongs to another account (007 A-08). */
    public Optional<Ticket> findOwned(UUID ticketId, UUID accountId) {
        return jdbc.sql(SELECT + " WHERE id = :id AND account_id = :accountId")
                .param("id", ticketId)
                .param("accountId", accountId)
                .query(TicketRepository::ticket).optional();
    }

    /** A ticket by its identifier, whoever owns it (staff look-up, 007 FR-012). */
    public Optional<Ticket> findById(UUID ticketId) {
        return jdbc.sql(SELECT + " WHERE id = :id").param("id", ticketId).query(TicketRepository::ticket).optional();
    }

    /**
     * Reads a ticket and locks its row until the transaction ends, so that concurrent validations of it are judged
     * one after the other (007 FR-007, research V-04). Must run inside a transaction.
     */
    public Optional<Ticket> lock(UUID ticketId) {
        return jdbc.sql(SELECT + " WHERE id = :id FOR UPDATE")
                .param("id", ticketId)
                .query(TicketRepository::ticket).optional();
    }

    /** A single ticket is used up by its accepted validation; its state change is kept (007 FR-006, TD-06). */
    public void markUsed(UUID ticketId, Instant at) {
        jdbc.sql("UPDATE ticket SET status = 'USED' WHERE id = :id AND status = 'ACTIVE'")
                .param("id", ticketId)
                .update();
        jdbc.sql("INSERT INTO ticket_state_change (ticket_id, status, changed_at) VALUES (:id, 'USED', :at)")
                .param("id", ticketId)
                .param("at", utc(at))
                .update();
    }

    /** The 24 hours of a pass start at its first accepted validation; later ones change nothing (Q-01). */
    public void startPass(UUID ticketId, Instant expiresAt) {
        jdbc.sql("UPDATE ticket SET expires_at = :expiresAt WHERE id = :id AND expires_at IS NULL")
                .param("id", ticketId)
                .param("expiresAt", utc(expiresAt))
                .update();
    }

    /** Stores a new active ticket and its first state change; false when the request already has a ticket. */
    public boolean add(Ticket ticket) {
        boolean added = jdbc.sql("""
                        INSERT INTO ticket (id, account_id, purchase_request_id, type_code, type_name, conditions,
                            price_paid_cents, status, purchased_at, expires_at)
                        VALUES (:id, :accountId, :requestId, :type, :name, :conditions, :price, 'ACTIVE',
                            :purchasedAt, :expiresAt)
                        ON CONFLICT (account_id, purchase_request_id) DO NOTHING
                        """)
                .param("id", ticket.id())
                .param("accountId", ticket.accountId())
                .param("requestId", ticket.purchaseRequestId())
                .param("type", ticket.type().name())
                .param("name", ticket.name())
                .param("conditions", ticket.conditions())
                .param("price", ticket.pricePaidCents())
                .param("purchasedAt", utc(ticket.purchasedAt()))
                .param("expiresAt", utc(ticket.expiresAt()), Types.TIMESTAMP_WITH_TIMEZONE)
                .update() == 1;
        if (added) {
            jdbc.sql("INSERT INTO ticket_state_change (ticket_id, status, changed_at) VALUES (:id, 'ACTIVE', :at)")
                    .param("id", ticket.id())
                    .param("at", utc(ticket.purchasedAt()))
                    .update();
        }
        return added;
    }

    /** The stored changes of state of a ticket, oldest first (011 FR-005). */
    public List<StateChange> stateChanges(UUID ticketId) {
        return jdbc.sql(STATE_CHANGES + " WHERE c.ticket_id = :id ORDER BY c.changed_at, c.id")
                .param("id", ticketId)
                .query(TicketRepository::stateChange).list();
    }

    /** The stored changes of state of every ticket of an account, by ticket, oldest first (011 FR-010). */
    public Map<UUID, List<StateChange>> stateChangesOfAccount(UUID accountId) {
        Map<UUID, List<StateChange>> byTicket = new LinkedHashMap<>();
        jdbc.sql(STATE_CHANGES + " JOIN ticket t ON t.id = c.ticket_id WHERE t.account_id = :accountId"
                        + " ORDER BY c.changed_at, c.id")
                .param("accountId", accountId)
                .query(TicketRepository::stateChange).list()
                .forEach(change -> byTicket.computeIfAbsent(change.ticketId(), id -> new ArrayList<>())
                        .add(change));
        return byTicket;
    }

    private static StateChange stateChange(ResultSet row, int n) throws SQLException {
        return new StateChange(row.getObject("ticket_id", UUID.class), row.getString("status"),
                row.getObject("changed_at", OffsetDateTime.class).toInstant());
    }

    private static Ticket ticket(ResultSet row, int n) throws SQLException {
        OffsetDateTime expiresAt = row.getObject("expires_at", OffsetDateTime.class);
        return new Ticket(row.getObject("id", UUID.class), row.getObject("account_id", UUID.class),
                row.getObject("purchase_request_id", UUID.class), TicketTypeCode.valueOf(row.getString("type_code")),
                row.getString("type_name"), row.getString("conditions"), row.getInt("price_paid_cents"),
                "USED".equals(row.getString("status")),
                row.getObject("purchased_at", OffsetDateTime.class).toInstant(),
                expiresAt == null ? null : expiresAt.toInstant());
    }

    private static OffsetDateTime utc(Instant instant) {
        return instant == null ? null : OffsetDateTime.ofInstant(instant, ZoneOffset.UTC);
    }
}
