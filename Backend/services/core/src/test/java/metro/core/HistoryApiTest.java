package metro.core;

import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.UUID;
import metro.core.account.Account;
import metro.core.account.AccountRepository;
import metro.core.account.Profile;
import metro.core.security.TestKeys;
import metro.core.security.TokenService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/**
 * 011 T019: the staff history of core, against PostgreSQL: disruptions of a period (US3, FR-006, FR-003) and
 * timetable versions (FR-009). One class, so the suite gains one application context only. Timetable rows a test adds
 * are removed by that test's own cleanup; disruptions are kept, as everywhere (TD-06).
 */
@SpringBootTest
@AutoConfigureMockMvc
class HistoryApiTest {

    private static final String PATH = "/api/v1/disruptions";

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", PostgresTestSupport::jdbcUrl);
        registry.add("spring.datasource.username", PostgresTestSupport.POSTGRES::getUsername);
        registry.add("spring.datasource.password", PostgresTestSupport.POSTGRES::getPassword);
        registry.add("metro.jwt.private-key", TestKeys::privateKeyPem);
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AccountRepository accounts;

    @Autowired
    private TokenService tokens;

    @Autowired
    private JdbcClient jdbc;

    private String staff;
    private String line;
    private String direction;
    private String seeded;

    @BeforeEach
    void prepare() {
        staff = bearer(Profile.STAFF);
        Map<String, Object> row = jdbc.sql("""
                        SELECT line_id, direction_id, timetable_version_id FROM timetable_version
                        WHERE service_day_type = 'WEEKDAY' ORDER BY line_id, direction_id, effective_from LIMIT 1
                        """).query().singleRow();
        line = (String) row.get("line_id");
        direction = (String) row.get("direction_id");
        seeded = (String) row.get("timetable_version_id");
    }

    @Test
    void aPeriodListsTheDisruptionsWhosePeriodOverlapsItWithTheirClosure() throws Exception {
        String id = create("2098-05-10T10:00", "2098-05-10T12:00");
        mockMvc.perform(post(PATH + "/" + id + "/closure").header("Authorization", staff))
                .andExpect(status().isOk());

        disruptions("?from=2098-05-10&to=2098-05-10", staff)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].disruptionId", hasItem(id)))
                .andExpect(jsonPath("$[?(@.disruptionId == '" + id + "')].state").value("CLOSED"))
                .andExpect(jsonPath("$[?(@.disruptionId == '" + id + "')].closedBy").value("Operations"));
        disruptions("?from=2098-05-01&to=2098-05-09", staff)
                .andExpect(jsonPath("$[*].disruptionId", not(hasItem(id))));
    }

    @Test
    void aDisruptionCreatedTodayIsInTodaysPeriodWhateverItsPeriod() throws Exception {
        String id = create("2098-06-01T10:00", "2098-06-01T12:00");
        String today = LocalDate.now(ZoneId.of("Europe/Lisbon")).toString();
        disruptions("?from=" + today + "&to=" + today, staff).andExpect(jsonPath("$[*].disruptionId", hasItem(id)));
    }

    @Test
    void withoutAPeriodTheListIsUnchanged() throws Exception {
        String id = create("2098-07-01T10:00", "2098-07-01T12:00");
        disruptions("", staff).andExpect(status().isOk()).andExpect(jsonPath("$[*].disruptionId", hasItem(id)));
    }

    @Test
    void aBadPeriodIsRefusedAndOnlyStaffList() throws Exception {
        disruptions("?from=2098-05-10", staff)
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PARAMETER"));
        disruptions("?from=2098-05-10&to=2098-05-09", staff).andExpect(status().isBadRequest());
        disruptions("?from=2098-05-01&to=2098-06-01", staff).andExpect(status().isBadRequest());
        disruptions("?from=nope&to=2098-05-01", staff).andExpect(status().isBadRequest());
        disruptions("?from=2098-05-10&to=2098-05-10", bearer(Profile.PASSENGER)).andExpect(status().isForbidden());
    }

    @Test
    void everyVersionIsListedNewestFirstAndAnOldOneOpensWithItsTrips() throws Exception {
        try {
            jdbc.sql("""
                            INSERT INTO timetable_version (timetable_version_id, line_id, direction_id,
                                service_day_type, effective_from)
                            VALUES ('history-test-v2', :line, :direction, 'WEEKDAY', DATE '2099-01-01')
                            """).param("line", line).param("direction", direction).update();

            version(base()).andExpect(status().isOk())
                    .andExpect(jsonPath("$[0].timetableVersionId").value("history-test-v2"))
                    .andExpect(jsonPath("$[0].sourceDocumentName").isEmpty())
                    .andExpect(jsonPath("$[0].inEffect").value(false))
                    .andExpect(jsonPath("$[*].timetableVersionId", hasItem(seeded)));
            version(base() + "/" + seeded).andExpect(status().isOk())
                    .andExpect(jsonPath("$.timetableVersionId").value(seeded))
                    .andExpect(jsonPath("$.trips.length()").value(greaterThan(0)))
                    .andExpect(jsonPath("$.trips[0].stops[0].scheduledTime").isNotEmpty());
        } finally {
            jdbc.sql("DELETE FROM timetable_version WHERE timetable_version_id = 'history-test-v2'").update();
        }
    }

    @Test
    void unknownOnesAreNotFoundAndOnlyStaffConsult() throws Exception {
        version(base() + "/no-such-version").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TIMETABLE_VERSION_NOT_FOUND"));
        version("/api/v2/staff/lines/no-line/directions/x/timetables/WEEKDAY/versions")
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("LINE_NOT_FOUND"));
        version("/api/v2/staff/lines/" + line + "/directions/" + direction + "/timetables/MONDAY/versions")
                .andExpect(status().isBadRequest());
        mockMvc.perform(get(base()).header("Authorization", bearer(Profile.PASSENGER)))
                .andExpect(status().isForbidden());
    }

    private String create(String start, String end) throws Exception {
        String body = """
                {"requestId":"%s","type":"DELAY","scope":"LINE","lineId":"line-1","periodStart":"%s",
                 "periodEnd":"%s","delayMinutes":5,"notice":"History test."}"""
                .formatted(UUID.randomUUID(), start, end);
        String created = mockMvc.perform(post(PATH).contentType(MediaType.APPLICATION_JSON).content(body)
                        .header("Authorization", staff))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(created, "$.disruptionId");
    }

    private ResultActions disruptions(String query, String authorization) throws Exception {
        return mockMvc.perform(get(PATH + query).header("Authorization", authorization));
    }

    private String base() {
        return "/api/v2/staff/lines/" + line + "/directions/" + direction + "/timetables/WEEKDAY/versions";
    }

    private ResultActions version(String path) throws Exception {
        return mockMvc.perform(get(path).header("Authorization", staff));
    }

    private String bearer(Profile profile) {
        Account account = new Account(UUID.randomUUID(), "h-" + UUID.randomUUID() + "@example.test", "Operations",
                "$2a$10$notused", profile, OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS));
        accounts.insert(account);
        return "Bearer " + tokens.issue(account).value();
    }
}
