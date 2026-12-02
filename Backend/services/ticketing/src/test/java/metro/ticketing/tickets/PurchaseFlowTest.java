package metro.ticketing.tickets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import metro.ticketing.ContainersSupport;
import metro.ticketing.events.EventsConfig;
import metro.ticketing.security.ApiException;
import metro.ticketing.security.ErrorCode;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.amqp.core.AmqpAdmin;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * 006 T008: the purchase against PostgreSQL and RabbitMQ (FR-003 to FR-005, FR-007, FR-008, FR-016, FR-017). The
 * address of core is unreachable in every test (SC-005).
 */
@SpringBootTest
class PurchaseFlowTest {

    private static final Duration WAIT = Duration.ofSeconds(30);
    private static final Instant NOW = Instant.parse("2026-12-02T10:00:00Z");
    private static final String QUEUE = "test.ticket-purchased";

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        ContainersSupport.register(registry);
        registry.add("metro.core.base-url", () -> "http://127.0.0.1:1");
    }

    @Autowired
    private PurchaseService purchases;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private AmqpAdmin admin;

    @Autowired
    private RabbitTemplate rabbit;

    @Autowired
    private JsonMapper json;

    @MockitoBean
    private Clock clock;

    private final UUID account = UUID.randomUUID();

    @BeforeEach
    void prepare() {
        when(clock.instant()).thenReturn(NOW);
        Queue queue = new Queue(QUEUE, true);
        admin.declareQueue(queue);
        admin.declareBinding(BindingBuilder.bind(queue).to(new TopicExchange(EventsConfig.EXCHANGE))
                .with("ticket.purchased.v1"));
        admin.purgeQueue(QUEUE);
    }

    @AfterEach
    void restoreTypes() {
        jdbc.sql("UPDATE ticket_type SET price_cents = CASE code WHEN 'SINGLE' THEN 150 ELSE 450 END, on_sale = TRUE")
                .update();
        admin.deleteQueue(QUEUE);
    }

    @Test
    void storesTheTicketItsStateChangeAndItsEvent() {
        PurchaseService.Result result = buy(UUID.randomUUID(), "SINGLE", 150);

        assertThat(result.created()).isTrue();
        Ticket ticket = result.ticket();
        Map<String, Object> row = jdbc.sql("""
                        SELECT account_id, type_code, type_name, conditions, price_paid_cents, status,
                            purchased_at = CAST(:now AS timestamptz) AS bought_now,
                            expires_at = CAST(:now AS timestamptz) + INTERVAL '720 hours' AS expires_in_30_days
                        FROM ticket WHERE id = :id
                        """).param("now", NOW.toString()).param("id", ticket.id()).query().singleRow();
        assertThat(row).containsEntry("account_id", account).containsEntry("type_code", "SINGLE")
                .containsEntry("type_name", "Single ticket").containsEntry("price_paid_cents", 150)
                .containsEntry("conditions", "One journey. Expires 30 days after purchase if unused. No transfers.")
                .containsEntry("status", "ACTIVE").containsEntry("bought_now", true)
                .containsEntry("expires_in_30_days", true);
        assertThat(jdbc.sql("SELECT status FROM ticket_state_change WHERE ticket_id = :id").param("id", ticket.id())
                .query(String.class).list()).containsExactly("ACTIVE");
        assertThat(eventsOf(ticket)).isEqualTo(1);
    }

    @Test
    void aPassHasNoExpiry() {
        Ticket ticket = buy(UUID.randomUUID(), "PASS_24H", 450).ticket();

        assertThat(ticket.expiresAt()).isNull();
        assertThat(jdbc.sql("SELECT count(*) FROM ticket WHERE id = :id AND expires_at IS NULL")
                .param("id", ticket.id()).query(Integer.class).single()).isEqualTo(1);
    }

    @Test
    void announcesTheTicketWithTheFieldsOfTheContract() {
        Ticket ticket = buy(UUID.randomUUID(), "SINGLE", 150).ticket();

        JsonNode event = nextEvent(ticket);
        assertThat(UUID.fromString(event.get("eventId").asString())).isNotNull();
        assertThat(event.get("eventType").asString()).isEqualTo("TicketPurchased");
        assertThat(event.get("version").asInt()).isEqualTo(1);
        assertThat(event.get("occurredAt").asString()).isEqualTo("2026-12-02T10:00:00Z");
        assertThat(event.get("producer").asString()).isEqualTo("ticketing");
        JsonNode data = event.get("data");
        assertThat(data.propertyNames()).containsExactlyInAnyOrder("ticketId", "ticketType", "pricePaidCents",
                "purchasedAt");
        assertThat(data.get("ticketType").asString()).isEqualTo("SINGLE");
        assertThat(data.get("pricePaidCents").asInt()).isEqualTo(150);
        assertThat(data.get("purchasedAt").asString()).isEqualTo("2026-12-02T10:00:00Z");
        assertThat(event.toString()).doesNotContain(account.toString());
    }

    @ParameterizedTest
    @ValueSource(ints = {2, 10})
    void repeatedInSequenceGivesOneTicketAndOneEvent(int times) {
        UUID request = UUID.randomUUID();
        Ticket first = buy(request, "SINGLE", 150).ticket();

        for (int i = 1; i < times; i++) {
            PurchaseService.Result again = buy(request, "SINGLE", 150);
            assertThat(again.created()).isFalse();
            assertThat(again.ticket()).isEqualTo(first);
        }
        assertThat(tickets(account)).isEqualTo(1);
        assertThat(eventsOf(first)).isEqualTo(1);
    }

    @ParameterizedTest
    @ValueSource(ints = {2, 10})
    void repeatedAtOnceGivesOneTicketAndOneEvent(int times) throws Exception {
        UUID request = UUID.randomUUID();
        List<PurchaseService.Result> results = atOnce(times, () -> buy(request, "SINGLE", 150));

        assertThat(results).filteredOn(PurchaseService.Result::created).hasSize(1);
        assertThat(results).extracting(result -> result.ticket().id()).containsOnly(results.getFirst().ticket().id());
        assertThat(tickets(account)).isEqualTo(1);
        assertThat(eventsOf(results.getFirst().ticket())).isEqualTo(1);
    }

    @Test
    void anotherTypeOrPriceWithTheSameKeyIsRefused() {
        UUID request = UUID.randomUUID();
        Ticket first = buy(request, "SINGLE", 150).ticket();

        assertRefused(() -> buy(request, "PASS_24H", 450), ErrorCode.PURCHASE_REQUEST_REUSED);
        assertRefused(() -> buy(request, "SINGLE", 151), ErrorCode.PURCHASE_REQUEST_REUSED);
        assertThat(tickets(account)).isEqualTo(1);
        assertThat(buy(request, "SINGLE", 150).ticket()).isEqualTo(first);
    }

    @Test
    void theSameKeyOfAnotherAccountBuysItsOwnTicket() {
        UUID request = UUID.randomUUID();
        UUID other = UUID.randomUUID();
        Ticket mine = buy(request, "SINGLE", 150).ticket();
        Ticket theirs = purchases.buy(other, new PurchaseRequest(request, "SINGLE", 150)).ticket();

        assertThat(theirs.id()).isNotEqualTo(mine.id());
        assertThat(tickets(account)).isEqualTo(1);
        assertThat(tickets(other)).isEqualTo(1);
    }

    @Test
    void aRepetitionStillWorksAfterThePriceAndTheSaleStatusChanged() {
        UUID request = UUID.randomUUID();
        Ticket first = buy(request, "SINGLE", 150).ticket();
        jdbc.sql("UPDATE ticket_type SET price_cents = 200, on_sale = FALSE WHERE code = 'SINGLE'").update();

        assertThat(buy(request, "SINGLE", 150).ticket()).isEqualTo(first);
    }

    @Test
    void aRepetitionShowsTheCurrentState() {
        UUID request = UUID.randomUUID();
        assertThat(buy(request, "SINGLE", 150).ticket().stateAt(NOW)).isEqualTo(TicketState.ACTIVE);

        Ticket later = buy(request, "SINGLE", 150).ticket();

        assertThat(later.stateAt(NOW.plus(Duration.ofDays(30)))).isEqualTo(TicketState.EXPIRED);
    }

    @Test
    void aChangedPriceIsRefusedAndTheKeyCanBeUsedAgain() {
        UUID request = UUID.randomUUID();
        jdbc.sql("UPDATE ticket_type SET price_cents = 200 WHERE code = 'SINGLE'").update();

        assertRefused(() -> buy(request, "SINGLE", 150), ErrorCode.PRICE_CHANGED);
        assertThat(tickets(account)).isZero();
        assertThat(buy(request, "SINGLE", 200).created()).isTrue();
    }

    @Test
    void aTypeThatIsNotOnSaleIsRefused() {
        jdbc.sql("UPDATE ticket_type SET on_sale = FALSE WHERE code = 'SINGLE'").update();

        assertRefused(() -> buy(UUID.randomUUID(), "SINGLE", 150), ErrorCode.TICKET_TYPE_NOT_ON_SALE);
        assertThat(tickets(account)).isZero();
    }

    @Test
    void anUnknownTypeIsRefused() {
        assertRefused(() -> buy(UUID.randomUUID(), "MONTHLY", 150), ErrorCode.TICKET_TYPE_NOT_FOUND);
    }

    @Test
    void aPurchaseMadeWhileTheBrokerIsDownIsAnnouncedLater() throws Exception {
        rabbitmqctl("stop_app");
        Ticket ticket;
        try {
            ticket = buy(UUID.randomUUID(), "SINGLE", 150).ticket();
            assertThat(tickets(account)).isEqualTo(1);
            Thread.sleep(1000);
            assertThat(jdbc.sql("SELECT count(*) FROM outbox_event WHERE published_at IS NULL "
                            + "AND payload -> 'data' ->> 'ticketId' = :id").param("id", ticket.id().toString())
                    .query(Integer.class).single()).isEqualTo(1);
        } finally {
            rabbitmqctl("start_app");
        }
        assertThat(nextEvent(ticket).get("eventType").asString()).isEqualTo("TicketPurchased");
    }

    private PurchaseService.Result buy(UUID request, String type, int priceCents) {
        return purchases.buy(account, new PurchaseRequest(request, type, priceCents));
    }

    private static void assertRefused(Callable<?> purchase, ErrorCode code) {
        assertThatThrownBy(purchase::call).isInstanceOfSatisfying(ApiException.class,
                exception -> assertThat(exception.code()).isEqualTo(code));
    }

    private int tickets(UUID owner) {
        return jdbc.sql("SELECT count(*) FROM ticket WHERE account_id = :owner").param("owner", owner)
                .query(Integer.class).single();
    }

    private int eventsOf(Ticket ticket) {
        return jdbc.sql("SELECT count(*) FROM outbox_event WHERE routing_key = :route "
                        + "AND payload -> 'data' ->> 'ticketId' = :id")
                .param("route", EventsConfig.TICKET_PURCHASED).param("id", ticket.id().toString())
                .query(Integer.class).single();
    }

    private JsonNode nextEvent(Ticket ticket) {
        List<JsonNode> found = new ArrayList<>();
        await().atMost(WAIT).ignoreExceptions().until(() -> {
            Message message = rabbit.receive(QUEUE, 500);
            if (message != null) {
                JsonNode event = json.readTree(message.getBody());
                if (ticket.id().toString().equals(event.get("data").get("ticketId").asString())) {
                    found.add(event);
                }
            }
            return !found.isEmpty();
        });
        return found.getFirst();
    }

    private static <T> List<T> atOnce(int times, Callable<T> call) throws Exception {
        try (ExecutorService pool = Executors.newFixedThreadPool(times)) {
            CountDownLatch start = new CountDownLatch(1);
            List<Future<T>> futures = new ArrayList<>();
            for (int i = 0; i < times; i++) {
                futures.add(pool.submit(() -> {
                    start.await();
                    return call.call();
                }));
            }
            start.countDown();
            List<T> results = new ArrayList<>();
            for (Future<T> future : futures) {
                results.add(future.get());
            }
            return results;
        }
    }

    private static void rabbitmqctl(String command) throws Exception {
        assertThat(ContainersSupport.RABBIT.execInContainer("rabbitmqctl", command).getExitCode()).isZero();
    }
}
