package metro.notification.history;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import metro.notification.ContainersSupport;
import metro.notification.TestTokens;
import metro.notification.inbox.Disruption;
import metro.notification.inbox.Disruption.Scope;
import metro.notification.inbox.Processing;
import metro.notification.network.Network;
import metro.notification.network.TargetCopy;
import metro.notification.network.TargetKind;
import metro.notification.subscriptions.ChangeType;
import metro.notification.subscriptions.Subscription;
import metro.notification.subscriptions.SubscriptionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/**
 * 011 T024: processed changes and subscription counts for staff, with no passenger identified (US4, FR-007, FR-008,
 * C-02), and the {@code readAt} of the passenger's inbox (FR-012).
 */
@SpringBootTest
@AutoConfigureMockMvc
class StaffHistoryTest {

    private static final Instant NOW = Instant.parse("2032-04-15T09:00:00Z");

    @DynamicPropertySource
    static void containers(DynamicPropertyRegistry registry) {
        ContainersSupport.register(registry);
        registry.add("metro.core.base-url", () -> "http://127.0.0.1:1");
        // One more cached context: keep its pool small so the suite stays under the database's connection limit.
        registry.add("spring.datasource.hikari.maximum-pool-size", () -> "2");
        registry.add("spring.datasource.hikari.minimum-idle", () -> "1");
    }

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private Processing processing;

    @Autowired
    private SubscriptionRepository subscriptions;

    @MockitoBean
    private Network network;

    @MockitoBean
    private Clock clock;

    private final UUID first = UUID.randomUUID();
    private final UUID second = UUID.randomUUID();
    private final String line = "l-" + UUID.randomUUID();

    @BeforeEach
    void prepare() {
        when(clock.instant()).thenReturn(NOW);
        when(network.find(any(), any())).thenThrow(new IllegalStateException("not used"));
    }

    private void follow(UUID account) {
        TargetCopy copy = new TargetCopy("My line", List.of(line), List.of(), List.of(), new TargetCopy.Copy(Map.of(),
                List.of(new TargetCopy.DirectionName(line, "out", "A → B")), null, null, null, null, null));
        subscriptions.add(account, new Subscription(TargetKind.LINE, line, "My line", NOW), copy);
    }

    private UUID delay() {
        Disruption disruption = new Disruption(UUID.randomUUID(), ChangeType.DELAY, Scope.LINE, line, null, null, null,
                List.of(), NOW, NOW.plusSeconds(3600), 10, "Road works");
        processing.process(UUID.randomUUID(), disruption);
        return disruption.id();
    }

    private ResultActions staff(String path) throws Exception {
        return mvc.perform(get(path).header("Authorization", "Bearer " + TestTokens.token("STAFF")));
    }

    @Test
    void aProcessedChangeShowsHowManyWereNotifiedAndReadAndNobodyIdentified() throws Exception {
        follow(first);
        follow(second);
        UUID change = delay();
        jdbc.sql("UPDATE notification SET read_at = :at WHERE account_id = :account")
                .param("at", OffsetDateTime.parse("2032-04-15T09:05:00Z")).param("account", first).update();

        String id = change.toString();
        staff("/api/v1/staff/history/changes?from=2032-04-15&to=2032-04-15")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.records[?(@.changeId == '" + id + "')].kind").value("DISRUPTION"))
                .andExpect(jsonPath("$.records[?(@.changeId == '" + id + "')].notified").value(2))
                .andExpect(jsonPath("$.records[?(@.changeId == '" + id + "')].read").value(1))
                .andExpect(jsonPath("$.records[?(@.changeId == '" + id + "')].summary.delayMinutes").value(10))
                .andExpect(jsonPath("$.records[?(@.changeId == '" + id + "')].summary.because").doesNotExist())
                .andExpect(content().string(not(containsString(first.toString()))))
                .andExpect(content().string(not(containsString(second.toString()))));
        staff("/api/v1/staff/history/changes?from=2032-04-16&to=2032-04-16")
                .andExpect(jsonPath("$.records[?(@.changeId == '" + id + "')]", hasSize(0)));
    }

    @Test
    void subscriptionCountsOfATarget() throws Exception {
        follow(first);
        follow(second);
        subscriptions.cancel(second, TargetKind.LINE, line, NOW.plusSeconds(60));

        staff("/api/v1/staff/history/subscriptions?kind=LINE&targetId=" + line + "&from=2032-04-14&to=2032-04-15")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(1))
                .andExpect(jsonPath("$.cancelled").value(1))
                .andExpect(jsonPath("$.days", hasSize(2)))
                .andExpect(jsonPath("$.days[1].date").value("2032-04-15"))
                .andExpect(jsonPath("$.days[1].created").value(2))
                .andExpect(jsonPath("$.days[1].cancelled").value(1))
                .andExpect(jsonPath("$.days[0].created").value(0))
                .andExpect(content().string(not(containsString(first.toString()))));
    }

    @Test
    void theInboxShowsWhenANotificationWasRead() throws Exception {
        follow(first);
        delay();
        mvc.perform(post("/api/v1/notifications/read").contentType(MediaType.APPLICATION_JSON)
                .content("{\"notificationIds\":" + jdbc.sql("SELECT id FROM notification WHERE account_id = :a")
                        .param("a", first).query(Long.class).list() + "}")
                .header("Authorization", "Bearer " + TestTokens.passenger(first.toString())))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/notifications")
                        .header("Authorization", "Bearer " + TestTokens.passenger(first.toString())))
                .andExpect(jsonPath("$.notifications[0].read").value(true))
                .andExpect(jsonPath("$.notifications[0].readAt").value("2032-04-15T09:00:00Z"));
    }

    @Test
    void badParametersAreRefusedAndOnlyStaffConsult() throws Exception {
        staff("/api/v1/staff/history/changes").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PARAMETER"));
        staff("/api/v1/staff/history/changes?from=2032-04-15&to=2032-06-15").andExpect(status().isBadRequest());
        staff("/api/v1/staff/history/changes?from=2032-04-15&to=2032-04-15&before=bad")
                .andExpect(status().isBadRequest());
        staff("/api/v1/staff/history/subscriptions?kind=LINE&from=2032-04-15&to=2032-04-15")
                .andExpect(status().isBadRequest());
        staff("/api/v1/staff/history/subscriptions?kind=BUS&targetId=x&from=2032-04-15&to=2032-04-15")
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/staff/history/changes?from=2032-04-15&to=2032-04-15")
                        .header("Authorization", "Bearer " + TestTokens.token("PASSENGER")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/staff/history/changes?from=2032-04-15&to=2032-04-15"))
                .andExpect(status().isUnauthorized());
    }
}
