package metro.ticketing.tickets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;

import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import metro.ticketing.ContainersSupport;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

/**
 * 006 FR-005, found in the review of the pull request: a retry looks for the ticket before the first purchase
 * commits, and locks the type only after that commit and a staff change. It must still return the first ticket.
 */
@SpringBootTest
class PurchaseRetryRaceTest {

    @DynamicPropertySource
    static void containers(DynamicPropertyRegistry registry) {
        ContainersSupport.register(registry);
    }

    @Autowired
    private PurchaseService purchases;

    @Autowired
    private JdbcClient jdbc;

    @MockitoSpyBean
    private TicketTypeRepository types;

    @AfterEach
    void restoreType() {
        jdbc.sql("UPDATE ticket_type SET price_cents = 150, on_sale = TRUE WHERE code = 'SINGLE'").update();
    }

    @ParameterizedTest
    @ValueSource(strings = {"price_cents = 200", "on_sale = FALSE"})
    void aRetryReturnsTheFirstTicketWhenAStaffChangeIsCommittedBeforeItsLock(String staffChange) {
        UUID account = UUID.randomUUID();
        PurchaseRequest request = new PurchaseRequest(UUID.randomUUID(), "SINGLE", 150);
        AtomicBoolean retryReachedTheLock = new AtomicBoolean();
        AtomicReference<PurchaseService.Result> first = new AtomicReference<>();
        doAnswer(lock -> {
            if (retryReachedTheLock.compareAndSet(false, true)) {
                // The retry has already missed the ticket. In other connections: the first purchase, then staff.
                CompletableFuture.runAsync(() -> {
                    first.set(purchases.buy(account, request));
                    jdbc.sql("UPDATE ticket_type SET " + staffChange + " WHERE code = 'SINGLE'").update();
                }).get(30, TimeUnit.SECONDS);
            }
            return lock.callRealMethod();
        }).when(types).lockForPurchase(any());

        PurchaseService.Result retry = purchases.buy(account, request);

        assertThat(first.get().created()).isTrue();
        assertThat(retry.created()).isFalse();
        assertThat(retry.ticket()).isEqualTo(first.get().ticket());
        assertThat(jdbc.sql("SELECT count(*) FROM ticket WHERE account_id = :account").param("account", account)
                .query(Integer.class).single()).isEqualTo(1);
    }
}
