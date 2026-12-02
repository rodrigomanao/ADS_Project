package metro.ticketing.tickets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import metro.ticketing.ContainersSupport;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.annotation.Transactional;

/** 006 T003: V2 in schema ticketing of PostgreSQL (data-model.md). Every test is rolled back. */
@SpringBootTest
@Transactional
class TicketMigrationTest {

    private static final OffsetDateTime AT = OffsetDateTime.parse("2026-12-02T10:00:00Z");

    @DynamicPropertySource
    static void containers(DynamicPropertyRegistry registry) {
        ContainersSupport.register(registry);
    }

    @Autowired
    private JdbcClient jdbc;

    @Test
    void hasTheTwoInitialTypesOnSale() {
        List<String> types = jdbc.sql("""
                        SELECT code || '|' || name || '|' || price_cents || '|' || on_sale || '|' || version
                        FROM ticket_type ORDER BY code
                        """).query(String.class).list();

        assertThat(types).containsExactly("PASS_24H|24-hour pass|450|true|1", "SINGLE|Single ticket|150|true|1");
        assertThat(jdbc.sql("SELECT conditions FROM ticket_type ORDER BY code").query(String.class).list())
                .containsExactly("Unlimited journeys for 24 hours from the first validation.",
                        "One journey. Expires 30 days after purchase if unused. No transfers.");
    }

    @Test
    void refusesAThirdType() {
        assertThrows(DataIntegrityViolationException.class, () -> jdbc.sql("""
                        INSERT INTO ticket_type (code, name, price_cents, conditions, on_sale, version, updated_at)
                        VALUES ('MONTHLY', 'Monthly', 3000, 'None.', true, 1, :at)
                        """).param("at", AT).update());
    }

    @ParameterizedTest
    @ValueSource(ints = {-1, 0, 100_001})
    void refusesAPriceOutOfRange(int price) {
        assertThrows(DataIntegrityViolationException.class, () -> updateType("price_cents", price));
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 100_000})
    void acceptsThePriceLimits(int price) {
        assertThat(updateType("price_cents", price)).isEqualTo(1);
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "   "})
    void refusesAnEmptyName(String name) {
        assertThrows(DataIntegrityViolationException.class, () -> updateType("name", name));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "   "})
    void refusesEmptyConditions(String conditions) {
        assertThrows(DataIntegrityViolationException.class, () -> updateType("conditions", conditions));
    }

    @Test
    void refusesANameOver100Characters() {
        assertThrows(DataIntegrityViolationException.class, () -> updateType("name", "x".repeat(101)));
    }

    @Test
    void refusesConditionsOver1000Characters() {
        assertThrows(DataIntegrityViolationException.class, () -> updateType("conditions", "x".repeat(1001)));
    }

    @Test
    void refusesASecondTicketOfTheSameAccountAndRequest() {
        UUID account = UUID.randomUUID();
        UUID request = UUID.randomUUID();
        insertTicket(account, request, "ACTIVE");

        assertThrows(DuplicateKeyException.class, () -> insertTicket(account, request, "ACTIVE"));
    }

    @Test
    void acceptsTheSameRequestOfAnotherAccount() {
        UUID request = UUID.randomUUID();
        insertTicket(UUID.randomUUID(), request, "ACTIVE");
        insertTicket(UUID.randomUUID(), request, "ACTIVE");

        assertThat(jdbc.sql("SELECT count(*) FROM ticket WHERE purchase_request_id = :request")
                .param("request", request).query(Integer.class).single()).isEqualTo(2);
    }

    @ParameterizedTest
    @ValueSource(strings = {"EXPIRED", "active", ""})
    void refusesAStatusThatIsNotStored(String status) {
        assertThrows(DataIntegrityViolationException.class,
                () -> insertTicket(UUID.randomUUID(), UUID.randomUUID(), status));
    }

    @Test
    void keepsStateChangesOfExistingTicketsOnly() {
        UUID ticket = insertTicket(UUID.randomUUID(), UUID.randomUUID(), "ACTIVE");
        assertThat(insertStateChange(ticket)).isEqualTo(1);

        assertThrows(DataIntegrityViolationException.class, () -> insertStateChange(UUID.randomUUID()));
    }

    /** {@code column} is always a literal of this class. */
    private int updateType(String column, Object value) {
        return jdbc.sql("UPDATE ticket_type SET " + column + " = :value WHERE code = 'SINGLE'")
                .param("value", value).update();
    }

    private UUID insertTicket(UUID account, UUID request, String status) {
        UUID id = UUID.randomUUID();
        jdbc.sql("""
                        INSERT INTO ticket (id, account_id, purchase_request_id, type_code, type_name, conditions,
                            price_paid_cents, status, purchased_at, expires_at)
                        VALUES (:id, :account, :request, 'PASS_24H', '24-hour pass', 'None.', 450, :status, :at, NULL)
                        """)
                .param("id", id).param("account", account).param("request", request).param("status", status)
                .param("at", AT).update();
        return id;
    }

    private int insertStateChange(UUID ticket) {
        return jdbc.sql("INSERT INTO ticket_state_change (ticket_id, status, changed_at) VALUES (:id, 'ACTIVE', :at)")
                .param("id", ticket).param("at", AT).update();
    }
}
