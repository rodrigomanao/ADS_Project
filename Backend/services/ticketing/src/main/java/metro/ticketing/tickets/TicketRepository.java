package metro.ticketing.tickets;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The tables {@code ticket} and {@code ticket_state_change} (006 data-model.md). Nothing is deleted (TD-06). */
@Repository
public class TicketRepository {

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
