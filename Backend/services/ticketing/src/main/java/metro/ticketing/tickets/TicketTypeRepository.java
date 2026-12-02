package metro.ticketing.tickets;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.List;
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

    private static TicketType type(ResultSet row, int n) throws SQLException {
        return new TicketType(TicketTypeCode.valueOf(row.getString("code")), row.getString("name"),
                row.getInt("price_cents"), row.getString("conditions"), row.getBoolean("on_sale"),
                row.getInt("version"), row.getObject("updated_at", OffsetDateTime.class).toInstant());
    }
}
