package metro.core.disruptions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import metro.core.PostgresTestSupport;
import metro.core.disruptions.DisruptionTestSupport.Draft;
import metro.core.disruptions.DisruptionTestSupport.MovableClock;
import metro.core.security.TestKeys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** 004 T021: the public effects of contracts/disruptions-api.yaml (FR-011, FR-015, FR-017, FR-019; SC-007; P-07). */
@SpringBootTest
@AutoConfigureMockMvc
class EffectsControllerTest {

    private static final String PATH = "/api/v1/disruptions/effects";
    private static final String NOW = "2026-12-03T10:30:00Z";

    @TestConfiguration(proxyBeanMethods = false)
    static class FixedTime {

        @Bean
        @Primary
        MovableClock movableClock() {
            return new MovableClock(Instant.parse(NOW));
        }
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", PostgresTestSupport::jdbcUrl);
        registry.add("spring.datasource.username", PostgresTestSupport.POSTGRES::getUsername);
        registry.add("spring.datasource.password", PostgresTestSupport.POSTGRES::getPassword);
        registry.add("spring.datasource.hikari.maximum-pool-size", () -> "16");
        registry.add("metro.jwt.private-key", TestKeys::privateKeyPem);
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private DisruptionService service;

    @Autowired
    private MovableClock clock;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private DataSource dataSource;

    @Autowired
    private PlatformTransactionManager transactionManager;

    private UUID staff;

    /** The container's database is shared by the Spring tests: what others recorded is closed first. */
    @BeforeEach
    void nothingOpen() {
        clock.set(NOW);
        staff = UUID.randomUUID();
        jdbc.sql("INSERT INTO account (id, email, name, password_hash, profile, created_at) "
                        + "VALUES (:id, :email, 'Ana Staff', 'hash', 'STAFF', :at)")
                .param("id", staff).param("email", staff + "@example.test")
                .param("at", OffsetDateTime.ofInstant(clock.instant(), ZoneOffset.UTC)).update();
        jdbc.sql("UPDATE disruption SET closed_by = :id, closed_at = created_at WHERE closed_at IS NULL")
                .param("id", staff).update();
    }

    @Test
    void withoutDisruptionsTheListsAreEmpty() throws Exception {
        effects("2026-12-03").andExpect(status().isOk())
                .andExpect(content().json("""
                        {"serviceDate":"2026-12-03","disruptions":[],"trips":[],"stops":[]}"""))
                .andExpect(jsonPath("$.length()").value(4));
    }

    @Test
    void anyoneSeesWhatChangesAndNothingAboutStaff() throws Exception {
        UUID cancelled = create(DisruptionTestSupport.tripCancellation().notice("No driver."));
        UUID stop = create(DisruptionTestSupport.stop());

        String body = effects("2026-12-03").andExpect(status().isOk())
                .andExpect(jsonPath("$.disruptions[*].disruptionId",
                        containsInAnyOrder(cancelled.toString(), stop.toString())))
                .andExpect(jsonPath("$.disruptions[0].length()").value(5))
                .andExpect(jsonPath("$.disruptions[?(@.type == 'CANCELLATION')].notice", contains("No driver.")))
                .andExpect(jsonPath("$.trips[?(@.tripId == '" + DisruptionTestSupport.LATE_TRIP + "')].cancelled",
                        contains(true)))
                .andExpect(jsonPath("$.trips[0].length()").value(5))
                .andExpect(jsonPath("$.stops.length()").value(1))
                .andExpect(jsonPath("$.stops[0].length()").value(4))
                .andExpect(jsonPath("$.stops[0].stopId").value("stop-mercado"))
                .andExpect(jsonPath("$.stops[0].until").value("2026-12-03T12:00:00Z"))
                .andExpect(content().string(not(containsString("Ana Staff"))))
                .andExpect(content().string(not(containsString(staff.toString()))))
                .andReturn().getResponse().getContentAsString();
        List<List<String>> notServed = JsonPath.read(body, "$.trips[?(@.cancelled == false)].notServedStopIds");
        assertThat(notServed).isNotEmpty().allSatisfy(stops -> assertThat(stops).containsExactly("stop-mercado"));
    }

    @Test
    void aChangeIsInTheNextAnswer() throws Exception {
        UUID id = create(DisruptionTestSupport.lineDelay());
        effects("2026-12-03").andExpect(jsonPath("$.disruptions[*].disruptionId", contains(id.toString())))
                .andExpect(jsonPath("$.trips[0].delayMinutes").value(10));

        service.close(staff, id);
        effects("2026-12-03").andExpect(jsonPath("$.disruptions.length()").value(0))
                .andExpect(jsonPath("$.trips.length()").value(0));
    }

    @Test
    void endedPeriodKeepsTheTripsItSelected() throws Exception {
        create(DisruptionTestSupport.lineDelay());
        clock.set("2026-12-03T12:30:00Z");

        effects("2026-12-03").andExpect(jsonPath("$.trips[0].delayMinutes").value(10));
    }

    @Test
    void yesterdayIsAnsweredWithoutStopsNow() throws Exception {
        create(DisruptionTestSupport.tripCancellation());
        create(DisruptionTestSupport.lineDiversion().period("2026-12-03T10:00", "2026-12-04T12:00"));
        clock.set("2026-12-04T00:10:00Z");

        effects("2026-12-03").andExpect(status().isOk())
                .andExpect(jsonPath("$.trips[?(@.tripId == '" + DisruptionTestSupport.LATE_TRIP + "')].cancelled",
                        contains(true)))
                .andExpect(jsonPath("$.stops.length()").value(0));
        effects("2026-12-04").andExpect(jsonPath("$.stops.length()").value(2));
    }

    @ParameterizedTest
    @ValueSource(strings = {"2026-12-01", "2026-12-04", "2099-01-01", "2026-13-01", "today", "2026-12-03T10:00", ""})
    void otherAndMalformedDatesAreRefused(String date) throws Exception {
        effects(date).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("serviceDate"));
    }

    @Test
    void missingDateIsRefused() throws Exception {
        mockMvc.perform(get(PATH)).andExpect(status().isBadRequest());
    }

    /** Lisbon is an hour ahead in summer: the day there decides. */
    @Test
    void todayIsTheDayInLisbon() throws Exception {
        clock.set("2027-07-01T23:30:00Z");

        effects("2027-07-02").andExpect(status().isOk());
        effects("2027-07-01").andExpect(status().isOk());
        effects("2027-06-30").andExpect(status().isBadRequest());
    }

    @Test
    void onlyTheEffectsArePublic() throws Exception {
        mockMvc.perform(get("/api/v1/disruptions")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/disruptions").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/disruptions/" + UUID.randomUUID() + "/closure"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post(PATH)).andExpect(status().isUnauthorized());
        mockMvc.perform(get(PATH + "/more")).andExpect(status().isUnauthorized());
    }

    @Test
    void openTransactionIsNotSeenUntilItCommits() throws Exception {
        UUID id = create(DisruptionTestSupport.lineDiversion());
        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            service.close(staff, id);
            assertThat(inAnotherThread(this::diversions)).hasSize(1);
        });
        assertThat(diversions()).isEmpty();
    }

    /** The reader has the disruption but not yet its stops when the closure commits. */
    @Test
    void closureBetweenTheQueriesLeavesTheWholeDisruption() throws Exception {
        UUID id = create(DisruptionTestSupport.lineDiversion());
        try (var lock = dataSource.getConnection(); var executor = Executors.newSingleThreadExecutor()) {
            lock.setAutoCommit(false);
            try (var statement = lock.createStatement()) {
                statement.execute("LOCK TABLE core.disruption_stop IN ACCESS EXCLUSIVE MODE");
            }
            Future<List<UUID>> reader = executor.submit(this::diversions);
            awaitBlocked(reader);
            jdbc.sql("UPDATE disruption SET closed_by = :staff, closed_at = now() WHERE id = :id")
                    .param("staff", staff).param("id", id).update();
            lock.rollback();
            lock.setAutoCommit(true);

            assertThat(reader.get(20, TimeUnit.SECONDS)).containsExactly(id);
        }
        assertThat(diversions()).isEmpty();
    }

    @Test
    void creationsAndClosuresAtOnceAreSeenWholeOrNotAtAll() throws Exception {
        List<Callable<Void>> calls = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            calls.add(() -> {
                UUID id = create(DisruptionTestSupport.lineDiversion());
                diversions();
                service.close(staff, id);
                return null;
            });
            calls.add(() -> {
                for (int n = 0; n < 5; n++) {
                    diversions();
                }
                return null;
            });
        }
        try (ExecutorService executor = Executors.newFixedThreadPool(calls.size())) {
            for (Future<Void> done : executor.invokeAll(calls)) {
                done.get();
            }
        }
        assertThat(diversions()).isEmpty();
    }

    /** P-11 and the web rely on it: a stop names one call of a trip. */
    @Test
    void officialTripsCallOnceAtEachStop() {
        assertThat(jdbc.sql("SELECT COUNT(*) FROM (SELECT 1 FROM scheduled_stop_time GROUP BY trip_id, stop_id "
                + "HAVING COUNT(*) > 1) repeated").query(Integer.class).single()).isZero();
    }

    @Test
    void failureOfTheDisruptionTablesIs503AndTimetablesStillAnswer() throws Exception {
        create(DisruptionTestSupport.lineDelay());
        jdbc.sql("ALTER TABLE disruption RENAME TO disruption_away").update();
        try {
            effects("2026-12-03").andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.code").value("SERVICE_UNAVAILABLE"))
                    .andExpect(content().string(not(containsString("disruption"))));
            mockMvc.perform(get("/api/v2/lines/line-1/timetables").param("directionId", "outbound")
                    .param("serviceDayType", "WEEKDAY"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.trips.length()").value(71));
            mockMvc.perform(get("/api/v2/lines")).andExpect(status().isOk());
        } finally {
            jdbc.sql("ALTER TABLE disruption_away RENAME TO disruption").update();
        }
    }

    /** Diversions now in effect; every one must have both stops, its trips and its notice. */
    private List<UUID> diversions() throws Exception {
        String body = effects("2026-12-03").andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        List<String> ids = JsonPath.read(body, "$.disruptions[*].disruptionId");
        for (String id : ids) {
            List<String> stops = JsonPath.read(body, "$.stops[?('" + id + "' in @.disruptionIds)].stopId");
            assertThat(stops).containsExactlyInAnyOrder("stop-mercado", "stop-camara");
            List<List<String>> trips = JsonPath.read(body, "$.trips[?('" + id + "' in @.disruptionIds)].tripId");
            assertThat(trips).isNotEmpty();
            List<String> notices = JsonPath.read(body, "$.disruptions[?(@.disruptionId == '" + id + "')].notice");
            assertThat(notices).containsExactly("Road works.");
        }
        return ids.stream().map(UUID::fromString).toList();
    }

    private static <T> T inAnotherThread(Callable<T> call) {
        try (ExecutorService executor = Executors.newSingleThreadExecutor()) {
            return executor.submit(call).get(20, TimeUnit.SECONDS);
        } catch (Exception e) {
            throw new AssertionError(e);
        }
    }

    private void awaitBlocked(Future<?> call) {
        Instant limit = Instant.now().plusSeconds(20);
        while (Instant.now().isBefore(limit)) {
            assertThat(call.isDone()).as("the reader must wait for the table").isFalse();
            if (jdbc.sql("SELECT COUNT(*) FROM pg_stat_activity WHERE datname = current_database() "
                    + "AND wait_event_type = 'Lock'").query(Integer.class).single() > 0) {
                return;
            }
        }
        throw new AssertionError("the reader never waited");
    }

    private UUID create(Draft draft) {
        return service.create(staff, draft.key(UUID.randomUUID()).build()).disruption().id();
    }

    private ResultActions effects(String date) throws Exception {
        return mockMvc.perform(get(PATH).param("serviceDate", date));
    }
}
