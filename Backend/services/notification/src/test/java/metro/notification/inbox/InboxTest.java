package metro.notification.inbox;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Connection;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.LongStream;
import java.util.stream.Stream;
import javax.sql.DataSource;
import metro.notification.ContainersSupport;
import metro.notification.TestTokens;
import metro.notification.inbox.Disruption.Scope;
import metro.notification.network.Network;
import metro.notification.network.TargetCopy;
import metro.notification.network.TargetKind;
import metro.notification.subscriptions.ChangeType;
import metro.notification.subscriptions.Subscription;
import metro.notification.subscriptions.SubscriptionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.CannotGetJdbcConnectionException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * 009 T027: the inbox over HTTP, against PostgreSQL (notification-api.yaml; FR-015 to FR-021; SC-004, SC-005; P-09).
 * There is no {@code core} here, and any use of the network would fail (FR-021).
 */
@SpringBootTest
@AutoConfigureMockMvc
class InboxTest {

    private static final Instant NOW = Instant.parse("2026-12-03T09:41:00.123456Z");
    private static final String LIST = "/api/v1/notifications";
    private static final String UNREAD = LIST + "/unread-count";
    private static final String READ = LIST + "/read";

    @DynamicPropertySource
    static void containers(DynamicPropertyRegistry registry) {
        ContainersSupport.register(registry);
        registry.add("metro.core.base-url", () -> "http://127.0.0.1:1");
    }

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private DataSource dataSource;

    @Autowired
    private JsonMapper json;

    @Autowired
    private Processing processing;

    @Autowired
    private ScheduleProcessing schedules;

    @Autowired
    private SubscriptionRepository subscriptions;

    @MockitoSpyBean
    private InboxRepository inbox;

    @MockitoBean
    private Network network;

    @MockitoBean
    private Clock clock;

    private final UUID account = UUID.randomUUID();
    private final UUID other = UUID.randomUUID();

    @BeforeEach
    void prepare() {
        when(clock.instant()).thenReturn(NOW);
        when(network.find(any(), any())).thenThrow(new IllegalStateException("the inbox does not use the network"));
    }

    static Stream<AbstractMockHttpServletRequestBuilder<?>> operations() {
        return Stream.of(get(LIST), get(LIST).param("before", "5"), get(UNREAD), body("{\"notificationIds\":[1]}"));
    }

    @ParameterizedTest
    @MethodSource("operations")
    void aVisitorIsNotSignedIn(AbstractMockHttpServletRequestBuilder<?> operation) throws Exception {
        mvc.perform(operation).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @ParameterizedTest
    @MethodSource("operations")
    void staffIsNotAllowed(AbstractMockHttpServletRequestBuilder<?> operation) throws Exception {
        mvc.perform(operation.header("Authorization", "Bearer " + TestTokens.token("STAFF")))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    void anEmptyInbox() throws Exception {
        as(account, get(LIST)).andExpect(status().isOk())
                .andExpect(content().json("{\"notifications\":[],\"more\":false}", JsonCompareMode.STRICT));
        unread(account, 0);
    }

    /** Every field of the contract, and no other, as processing stored it. */
    @Test
    void showsADisruptionOfATrip() throws Exception {
        String line = "l-" + UUID.randomUUID();
        Disruption disruption = new Disruption(UUID.randomUUID(), ChangeType.DIVERSION, Scope.TRIP, line, "out", "t1",
                LocalDate.parse("2026-12-03"), List.of("s1", "s2"), Instant.parse("2026-12-03T22:35:00Z"),
                Instant.parse("2026-12-03T22:53:24Z"), null, "<b>Obras</b> \"Ação\" 🚍");
        follow(line, Map.of(line, "República – Serpins", "s1", "Câmara"));
        processing.process(UUID.randomUUID(), disruption);

        as(account, get(LIST)).andExpect(status().isOk()).andExpect(content().json("""
                {"notifications":[{"id":%d,"changeId":"%s","type":"DIVERSION","scope":"TRIP",
                  "line":{"id":"%s","name":"República – Serpins"},"tripId":"t1",
                  "direction":{"id":"out","name":"A → B"},"serviceDate":"2026-12-03",
                  "departureAt":"2026-12-03T22:35:00Z",
                  "stops":[{"id":"s1","name":"Câmara"},{"id":"s2","name":"s2"}],
                  "periodStart":"2026-12-03T22:35:00Z","periodEnd":"2026-12-03T22:53:24Z",
                  "notice":"<b>Obras</b> \\"Ação\\" 🚍","because":["My line"],
                  "receivedAt":"2026-12-03T09:41:00.123456Z","read":false}],"more":false}
                """.formatted(ids(account).getFirst(), disruption.id(), line), JsonCompareMode.STRICT));
    }

    @Test
    void showsADisruptionOfALineWithoutNotice() throws Exception {
        String line = "l-" + UUID.randomUUID();
        Disruption disruption = new Disruption(UUID.randomUUID(), ChangeType.DELAY, Scope.LINE, line, null, null, null,
                List.of(), Instant.parse("2026-12-03T10:00:00Z"), Instant.parse("2026-12-03T12:00:00Z"), 10, null);
        follow(line, Map.of());
        processing.process(UUID.randomUUID(), disruption);

        as(account, get(LIST)).andExpect(content().json("""
                {"notifications":[{"id":%d,"changeId":"%s","type":"DELAY","scope":"LINE",
                  "line":{"id":"%s","name":"%s"},"stops":[],"periodStart":"2026-12-03T10:00:00Z",
                  "periodEnd":"2026-12-03T12:00:00Z","delayMinutes":10,"because":["My line"],
                  "receivedAt":"2026-12-03T09:41:00.123456Z","read":false}],"more":false}
                """.formatted(ids(account).getFirst(), disruption.id(), line, line), JsonCompareMode.STRICT));
    }

    @Test
    void theNewestIsFirstEvenWhenReceivedAtTheSameTime() throws Exception {
        List<Long> added = add(account, 5);
        add(other, 3);

        assertThat(listed(account, null)).isEqualTo(added.reversed());
    }

    @ParameterizedTest
    @ValueSource(ints = {49, 50, 51, 100, 101, 120})
    void fiftyAtATimeAndTheRestWithBefore(int count) throws Exception {
        List<Long> added = add(account, count);
        add(other, 1);

        List<Long> all = new ArrayList<>();
        Long before = null;
        int pages = 0;
        boolean more = true;
        while (more) {
            JsonNode page = page(account, before);
            List<Long> ids = ids(page);
            assertThat(ids).hasSizeBetween(1, 50);
            all.addAll(ids);
            before = ids.getLast();
            more = page.get("more").asBoolean();
            pages++;
        }
        assertThat(pages).isEqualTo((count + 49) / 50);
        assertThat(all).isEqualTo(added.reversed());
    }

    /** One that arrives while the older ones are read does not move them. */
    @Test
    void aNewOneDoesNotMoveTheOlderPages() throws Exception {
        List<Long> added = add(account, 60);
        List<Long> first = listed(account, null);
        add(account, 5);

        assertThat(listed(account, first.getLast())).isEqualTo(added.subList(0, 10).reversed());
    }

    @Test
    void beforeTheOldestThereIsNothing() throws Exception {
        List<Long> added = add(account, 2);

        as(account, get(LIST).param("before", added.getFirst().toString()))
                .andExpect(content().json("{\"notifications\":[],\"more\":false}", JsonCompareMode.STRICT));
        assertThat(listed(account, Long.MAX_VALUE)).hasSize(2);
        assertThat(listed(account, 1L)).isEmpty();
    }

    /** An identifier of another passenger is only a position: nothing of theirs is shown. */
    @Test
    void beforeAnIdentifierOfAnotherPassenger() throws Exception {
        List<Long> mine = add(account, 2);
        Long theirs = add(other, 1).getFirst();

        assertThat(listed(account, theirs)).isEqualTo(mine.reversed());
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "-1", "1.5", "x", "", " ", "9223372036854775808", "1e3", "+1", "0x10", "secretish"})
    void aBadBeforeIsRefused(String before) throws Exception {
        as(account, get(LIST).param("before", before)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("before"))
                .andExpect(content().string(not(containsString("secretish"))));
    }

    @Test
    void marksOne() throws Exception {
        List<Long> added = add(account, 3);

        mark(account, added.get(1)).andExpect(status().isOk())
                .andExpect(content().json("{\"unread\":2}", JsonCompareMode.STRICT));

        unread(account, 2);
        assertThat(readIds(account)).containsExactly(added.get(1));
        as(account, get(LIST)).andExpect(jsonPath("$.notifications[0].read").value(false))
                .andExpect(jsonPath("$.notifications[1].read").value(true))
                .andExpect(jsonPath("$.notifications[2].read").value(false));
    }

    @Test
    void marksMany() throws Exception {
        List<Long> added = add(account, 60);

        mark(account, added.subList(10, 60).toArray(Long[]::new)).andExpect(jsonPath("$.unread").value(10));

        assertThat(readIds(account)).containsExactlyInAnyOrderElementsOf(added.subList(10, 60));
    }

    /** Read is final, and repeating it keeps the first moment (FR-017). */
    @ParameterizedTest
    @ValueSource(ints = {2, 10})
    void markingAgainChangesNothing(int times) throws Exception {
        Long id = add(account, 1).getFirst();
        mark(account, id);
        for (int i = 1; i < times; i++) {
            when(clock.instant()).thenReturn(NOW.plusSeconds(i));
            mark(account, id).andExpect(status().isOk()).andExpect(jsonPath("$.unread").value(0));
        }
        assertThat(readAt(id)).isEqualTo(NOW);
    }

    @Test
    void theSameIdentifierTwiceInARequest() throws Exception {
        Long id = add(account, 2).getFirst();

        mark(account, id, id).andExpect(status().isOk()).andExpect(jsonPath("$.unread").value(1));
    }

    /** Those of another passenger and those that do not exist give the same answer, and nothing changes (FR-020). */
    @Test
    void unknownAndOfAnotherPassengerAreIgnored() throws Exception {
        Long mine = add(account, 1).getFirst();
        Long theirs = add(other, 1).getFirst();

        String ofOther = mark(account, theirs).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString();
        String unknown = mark(account, Long.MAX_VALUE).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString();
        assertThat(ofOther).isEqualTo(unknown).isEqualTo("{\"unread\":1}");
        mark(account, 0L, -5L).andExpect(status().isOk());
        unread(other, 1);
        unread(account, 1);

        mark(account, theirs, mine, Long.MAX_VALUE).andExpect(jsonPath("$.unread").value(0));
        unread(other, 1);
        assertThat(readIds(other)).isEmpty();
    }

    /** One that arrives after the page was shown is not in the request, so it stays unread (FR-018). */
    @Test
    void oneThatArrivesMeanwhileStaysUnread() throws Exception {
        add(account, 3);
        List<Long> shown = listed(account, null);
        Long late = add(account, 1).getFirst();

        mark(account, shown.toArray(Long[]::new)).andExpect(jsonPath("$.unread").value(1));

        assertThat(readIds(account)).doesNotContain(late).hasSize(3);
    }

    @RepeatedTest(5)
    void theFirstReadingTimeIsKeptUnderTenAtOnce() throws Exception {
        List<Long> added = add(account, 20);
        AtomicInteger second = new AtomicInteger();
        when(clock.instant()).thenAnswer(call -> NOW.plusSeconds(second.incrementAndGet()));
        List<Map<Long, Instant>> seen = Collections.synchronizedList(new ArrayList<>());

        atOnce(10, number -> {
            // Each in another order: they lock the rows of one another.
            List<Long> order = new ArrayList<>(added);
            Collections.rotate(order, number * 2);
            if (number % 2 == 1) {
                Collections.reverse(order);
            }
            assertThat(mark(account, order.toArray(Long[]::new)).andReturn().getResponse().getStatus()).isEqualTo(200);
            seen.add(readTimes(account));
            return number;
        });

        assertThat(seen).hasSize(10).containsOnly(readTimes(account));
        assertThat(readTimes(account)).hasSize(20);
    }

    /** Interleaved: another transaction is marking it, uncommitted. */
    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void waitsForAnotherMarkingStillOpen(boolean commits) throws Exception {
        Long id = add(account, 1).getFirst();
        Instant first = NOW.minusSeconds(60);
        try (ExecutorService thread = Executors.newSingleThreadExecutor();
                Connection open = dataSource.getConnection()) {
            open.setAutoCommit(false);
            try (var update = open.prepareStatement("UPDATE notification SET read_at = ? WHERE id = ?")) {
                update.setObject(1, OffsetDateTime.ofInstant(first, ZoneOffset.UTC));
                update.setLong(2, id);
                update.executeUpdate();
            }
            Future<ResultActions> marking = thread.submit(() -> mark(account, id));
            Thread.sleep(500);
            assertThat(marking.isDone()).isFalse();
            if (commits) {
                open.commit();
            } else {
                open.rollback();
            }
            marking.get(10, TimeUnit.SECONDS).andExpect(status().isOk()).andExpect(jsonPath("$.unread").value(0));
            open.setAutoCommit(true);
        }
        assertThat(readAt(id)).isEqualTo(commits ? first : NOW);
    }

    /** A disruption processed while the passenger marks: what is marked is what was asked. */
    @RepeatedTest(3)
    void markingWhileOthersArrive() throws Exception {
        List<Long> shown = add(account, 30);

        atOnce(2, number -> {
            if (number == 0) {
                for (Long id : shown) {
                    mark(account, id);
                }
            } else {
                add(account, 30);
            }
            return number;
        });

        assertThat(readIds(account)).containsExactlyInAnyOrderElementsOf(shown);
        unread(account, 30);
    }

    @Test
    void theNumberIsOfTheCallerOnly() throws Exception {
        add(account, 120);
        add(other, 2);

        unread(account, 120);
        unread(other, 2);
        unread(UUID.randomUUID(), 0);
    }

    static Stream<String> badBodies() {
        return Stream.of("", "x", "{}", "[]", "null", "{\"notificationIds\":null}", "{\"notificationIds\":[]}",
                "{\"notificationIds\":[null]}", "{\"notificationIds\":[1,null]}", "{\"notificationIds\":\"1\"}",
                "{\"notificationIds\":1}", "{\"notificationIds\":[\"1\"]}", "{\"notificationIds\":[1.5]}",
                "{\"notificationIds\":[true]}", "{\"notificationIds\":[9223372036854775808]}",
                "{\"notificationIds\":[{}]}", "{\"notificationIds\":" + LongStream.rangeClosed(1, 101).boxed().toList()
                        + "}");
    }

    @ParameterizedTest
    @MethodSource("badBodies")
    void aBadBodyIsRefused(String bad) throws Exception {
        as(account, body(bad)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void aHundredIdentifiersAreAccepted() throws Exception {
        List<Long> added = add(account, 100);

        mark(account, added.toArray(Long[]::new)).andExpect(status().isOk()).andExpect(jsonPath("$.unread").value(0));
    }

    @Test
    void theDatabaseIsDown() throws Exception {
        doThrow(new CannotGetJdbcConnectionException("down")).when(inbox).page(any(), any(), anyInt());
        doThrow(new CannotGetJdbcConnectionException("down")).when(inbox).unread(any());
        doAnswer(call -> {
            throw new CannotGetJdbcConnectionException("down");
        }).when(inbox).markRead(any(), any(), any());

        for (var operation : operations().toList()) {
            as(account, operation).andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.code").value("SERVICE_UNAVAILABLE"));
        }
    }

    /** 009 T049, FR-024: a timetable change and a disruption, each with its own fields only. */
    @Test
    void bothShapesOfNotification() throws Exception {
        String line = "l-" + UUID.randomUUID();
        follow(line, Map.of(line, "Line 1"));
        Disruption disruption = new Disruption(UUID.randomUUID(), ChangeType.DELAY, Scope.LINE, line, null, null, null,
                List.of(), NOW, NOW.plusSeconds(60), 10, null);
        ScheduleChange change = new ScheduleChange(line, line, "out", "SATURDAY", LocalDate.parse("2026-12-12"));
        processing.process(UUID.randomUUID(), disruption);
        schedules.process(UUID.randomUUID(), change);
        List<Long> ids = ids(account);

        as(account, get(LIST)).andExpect(status().isOk()).andExpect(content().json("""
                {"more":false,"notifications":[
                 {"id":%d,"changeId":"%s","type":"SCHEDULE","line":{"id":"%s","name":"Line 1"},
                  "direction":{"id":"out","name":"A → B"},"serviceDayType":"SATURDAY","effectiveFrom":"2026-12-12",
                  "because":["My line"],"endingTrips":[],"receivedAt":"%s","read":false},
                 {"id":%d,"changeId":"%s","type":"DELAY","scope":"LINE","line":{"id":"%s","name":"Line 1"},"stops":[],
                  "periodStart":"%s","periodEnd":"%s","delayMinutes":10,"because":["My line"],"receivedAt":"%s",
                  "read":false}]}
                """.formatted(ids.get(1), change.id(), line, NOW, ids.get(0), disruption.id(), line, NOW,
                NOW.plusSeconds(60), NOW), JsonCompareMode.STRICT));

        mark(account, ids.get(1)).andExpect(status().isOk());
        unread(account, 1);
    }

    private void follow(String line, Map<String, String> names) {
        TargetCopy copy = new TargetCopy("My line", List.of(line), List.of(), List.of(), new TargetCopy.Copy(names,
                List.of(new TargetCopy.DirectionName(line, "out", "A → B")), null, null, null, null, null));
        subscriptions.add(account, new Subscription(TargetKind.LINE, line, "My line", NOW), copy);
    }

    /** Stores notifications, oldest first, all received at the same time. */
    private List<Long> add(UUID passenger, int count) {
        List<Long> added = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            UUID change = UUID.randomUUID();
            inbox.claim(change, UUID.randomUUID(), NOW);
            inbox.add(passenger, change, new Content(ChangeType.STOP, Scope.STOP, null, null, null, null, null,
                    List.of(new Content.Named("s1", "Stop 1")), NOW, NOW.plusSeconds(60), null, null, List.of("S")),
                    NOW);
            added.add(jdbc.sql("SELECT id FROM notification WHERE change_id = :id").param("id", change)
                    .query(Long.class).single());
        }
        return added;
    }

    private static AbstractMockHttpServletRequestBuilder<?> body(String json) {
        return post(READ).contentType(MediaType.APPLICATION_JSON).content(json);
    }

    private ResultActions as(UUID passenger, AbstractMockHttpServletRequestBuilder<?> operation) throws Exception {
        return mvc.perform(operation.header("Authorization",
                "Bearer " + TestTokens.passenger(passenger.toString())));
    }

    private ResultActions mark(UUID passenger, Long... ids) throws Exception {
        return as(passenger, body("{\"notificationIds\":" + List.of(ids) + "}"));
    }

    private void unread(UUID passenger, int expected) throws Exception {
        as(passenger, get(UNREAD)).andExpect(status().isOk())
                .andExpect(content().json("{\"unread\":" + expected + "}", JsonCompareMode.STRICT));
    }

    private JsonNode page(UUID passenger, Long before) throws Exception {
        var request = before == null ? get(LIST) : get(LIST).param("before", before.toString());
        return json.readTree(as(passenger, request).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsByteArray());
    }

    private List<Long> listed(UUID passenger, Long before) throws Exception {
        return ids(page(passenger, before));
    }

    private static List<Long> ids(JsonNode page) {
        List<Long> ids = new ArrayList<>();
        page.get("notifications").forEach(one -> ids.add(one.get("id").asLong()));
        return ids;
    }

    private List<Long> ids(UUID passenger) {
        return jdbc.sql("SELECT id FROM notification WHERE account_id = :account ORDER BY id")
                .param("account", passenger).query(Long.class).list();
    }

    private List<Long> readIds(UUID passenger) {
        return new ArrayList<>(readTimes(passenger).keySet());
    }

    private Map<Long, Instant> readTimes(UUID passenger) {
        Map<Long, Instant> times = new TreeMap<>();
        jdbc.sql("SELECT id, read_at FROM notification WHERE account_id = :account AND read_at IS NOT NULL")
                .param("account", passenger).query((row, n) -> times.put(row.getLong("id"),
                        row.getObject("read_at", OffsetDateTime.class).toInstant())).list();
        return times;
    }

    private Instant readAt(Long id) {
        return jdbc.sql("SELECT read_at FROM notification WHERE id = :id").param("id", id)
                .query(OffsetDateTime.class).single().toInstant();
    }

    /** One numbered piece of work. */
    private interface Work<T> {
        T run(int number) throws Exception;
    }

    private static <T> void atOnce(int times, Work<T> work) throws Exception {
        CyclicBarrier start = new CyclicBarrier(times);
        List<Callable<T>> calls = new ArrayList<>();
        for (int i = 0; i < times; i++) {
            int number = i;
            calls.add(() -> {
                start.await();
                return work.run(number);
            });
        }
        try (ExecutorService threads = Executors.newFixedThreadPool(times)) {
            for (Future<T> result : threads.invokeAll(calls)) {
                result.get();
            }
        }
    }

    /** Without a free connection the answer is 503 before the 5 s of the web (P-10) and the 30 s of the gateway. */
    @Test
    void doesNotWaitLongForADatabaseThatDoesNotAnswer() throws Exception {
        List<Connection> taken = new ArrayList<>();
        try {
            for (int i = 0; i < 10; i++) {
                taken.add(dataSource.getConnection());
            }
            long start = System.nanoTime();

            String token = TestTokens.passenger(UUID.randomUUID().toString());
            mvc.perform(get(UNREAD).header("Authorization", "Bearer " + token))
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.code").value("SERVICE_UNAVAILABLE"));
            assertThat(TimeUnit.NANOSECONDS.toSeconds(System.nanoTime() - start)).isLessThan(5);
        } finally {
            for (Connection connection : taken) {
                connection.close();
            }
        }
    }
}
