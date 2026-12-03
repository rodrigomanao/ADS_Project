package metro.ticketing.tickets;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The table {@code ticket_type} (006 data-model.md). */
@Repository
public class TicketTypeRepository {

    private final JdbcClient jdbc;

    public TicketTypeRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Both types, on sale or not, single ticket first. */
    public List<TicketType> all() {
        return jdbc.sql("SELECT code, name, price_cents, conditions, on_sale, version, updated_at FROM ticket_type")
                .query(TicketTypeRepository::type).list().stream()
                .sorted(Comparator.comparing(TicketType::code))
                .toList();
    }

    /** The type, which nobody can change until the current transaction ends (P-03). */
    public TicketType lockForPurchase(TicketTypeCode code) {
        return jdbc.sql("""
                        SELECT code, name, price_cents, conditions, on_sale, version, updated_at
                        FROM ticket_type WHERE code = :code FOR SHARE
                        """)
                .param("code", code.name())
                .query(TicketTypeRepository::type).single();
    }

    /** Changes the type and raises its version; empty when its version is no longer the one given (FR-015). */
    public Optional<TicketType> update(TicketTypeCode code, TicketTypeUpdate change, Instant now) {
        return jdbc.sql("""
                        UPDATE ticket_type SET name = :name, price_cents = :price, conditions = :conditions,
                            on_sale = :onSale, version = version + 1, updated_at = :now
                        WHERE code = :code AND version = :version
                        RETURNING code, name, price_cents, conditions, on_sale, version, updated_at
                        """)
                .param("name", change.name())
                .param("price", change.priceCents())
                .param("conditions", change.conditions())
                .param("onSale", change.onSale())
                .param("now", OffsetDateTime.ofInstant(now, ZoneOffset.UTC))
                .param("code", code.name())
                .param("version", change.version())
                .query(TicketTypeRepository::type).optional();
    }

    private static TicketType type(ResultSet row, int n) throws SQLException {
        return new TicketType(TicketTypeCode.valueOf(row.getString("code")), row.getString("name"),
                row.getInt("price_cents"), row.getString("conditions"), row.getBoolean("on_sale"),
                row.getInt("version"), row.getObject("updated_at", OffsetDateTime.class).toInstant());
    }
}
