package metro.core.disruptions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import metro.core.PostgresTestSupport;
import metro.core.account.Account;
import metro.core.account.AccountRepository;
import metro.core.account.Profile;
import metro.core.security.SecurityConfig;
import metro.core.security.SigningKeys;
import metro.core.security.TestKeys;
import metro.core.security.TokenService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** 004 T014: the staff operations of contracts/disruptions-api.yaml (FR-006, FR-011; SC-005; P-12). */
@SpringBootTest
@AutoConfigureMockMvc
class DisruptionControllerTest {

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

    @BeforeEach
    void signIn() {
        staff = bearer(Profile.STAFF);
    }

    @Test
    void createdIs201AndItsRepetition200WithTheSameBody() throws Exception {
        String body = lineDelay(UUID.randomUUID(), 10);

        String first = create(staff, body).andExpect(status().isCreated())
                .andExpect(jsonPath("$.length()").value(17))
                .andExpect(jsonPath("$.type").value("DELAY"))
                .andExpect(jsonPath("$.scope").value("LINE"))
                .andExpect(jsonPath("$.lineId").value("line-1"))
                .andExpect(jsonPath("$.periodStart").value("2099-07-01T09:00:00Z"))
                .andExpect(jsonPath("$.periodEnd").value("2099-07-01T11:00:00Z"))
                .andExpect(jsonPath("$.delayMinutes").value(10))
                .andExpect(jsonPath("$.affectedStopIds.length()").value(0))
                .andExpect(jsonPath("$.notice").value("Road <b>works</b>."))
                .andExpect(jsonPath("$.state").value("UPCOMING"))
                .andExpect(jsonPath("$.createdBy").value("Operations"))
                .andExpect(content().string(not(containsString("@example.test"))))
                .andReturn().getResponse().getContentAsString();
        create(staff, body).andExpect(status().isOk()).andExpect(content().json(first));
        create(staff, body.replace(":10,", ":11,")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("DISRUPTION_REQUEST_REUSED"));
    }

    @Test
    void tripOfTheOfficialTimetableIsRecorded() throws Exception {
        create(staff, """
                {"requestId":"%s","type":"CANCELLATION","scope":"TRIP",
                 "tripId":"mm-2026-11-28-s2-DU-0-585","serviceDate":"2099-12-03"}""".formatted(UUID.randomUUID()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.serviceDate").value("2099-12-03"))
                .andExpect(jsonPath("$.lineId").value("line-1"))
                .andExpect(jsonPath("$.periodEnd").value("2099-12-04T00:55:32Z"));
    }

    @Test
    void listHasTheRecordedOnesWithTheirState() throws Exception {
        String id = createdId();

        mockMvc.perform(get(PATH).header("Authorization", staff))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].disruptionId", hasItem(id)))
                .andExpect(content().string(not(containsString("@example.test"))));
    }

    @Test
    void closureIsRepeatableAndUnknownIsNotFound() throws Exception {
        String id = createdId();

        String first = close(staff, id).andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("CLOSED"))
                .andExpect(jsonPath("$.closedBy").value("Operations"))
                .andReturn().getResponse().getContentAsString();
        close(bearer(Profile.STAFF), id).andExpect(status().isOk()).andExpect(content().json(first));
        close(staff, UUID.randomUUID().toString()).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("DISRUPTION_NOT_FOUND"));
        close(staff, "not-an-id").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("disruptionId"));
    }

    @Test
    void closureOfAnEndedOneIsRefused() throws Exception {
        String id = createdId();
        jdbc.sql("UPDATE disruption SET period_start = now() - interval '2 h', period_end = now() - interval '1 h' "
                + "WHERE id = :id").param("id", UUID.fromString(id)).update();

        close(staff, id).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("DISRUPTION_ENDED"));
    }

    @Test
    void onlyStaffWithAValidTokenAreLetIn() throws Exception {
        int before = count();
        String id = UUID.randomUUID().toString();
        SigningKeys other = SigningKeys.fromPem(TestKeys.newPrivateKeyPem());
        String foreign = "Bearer " + TestKeys.token(other, SecurityConfig.ISSUER, SecurityConfig.AUDIENCE, "STAFF",
                Instant.now(), Duration.ofHours(1));
        String expired = "Bearer " + TestKeys.token(TestKeys.signingKeys(), SecurityConfig.ISSUER,
                SecurityConfig.AUDIENCE, "STAFF", Instant.now().minus(Duration.ofHours(9)), Duration.ofHours(8));
        for (String token : java.util.Arrays.asList(null, foreign, expired)) {
            create(token, lineDelay(UUID.randomUUID(), 5)).andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
            close(token, id).andExpect(status().isUnauthorized());
            list(token).andExpect(status().isUnauthorized());
        }
        String passenger = bearer(Profile.PASSENGER);
        create(passenger, lineDelay(UUID.randomUUID(), 5)).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        close(passenger, id).andExpect(status().isForbidden());
        list(passenger).andExpect(status().isForbidden());
        assertThat(count()).isEqualTo(before);
    }

    /** P-12: the token is valid, its account does not exist. */
    @Test
    void staffTokenOfAnAccountThatDoesNotExistIsUnauthenticated() throws Exception {
        int before = count();
        String token = "Bearer " + TestKeys.token("STAFF");

        create(token, lineDelay(UUID.randomUUID(), 5)).andExpect(status().isUnauthorized());
        close(token, createdId()).andExpect(status().isUnauthorized());
        assertThat(count()).isEqualTo(before + 1);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "requestId | \"x\"", "type | \"STRIKE\"", "type | 0", "scope | \"ZONE\"", "scope | 1",
        "periodStart | \"soon\"", "periodStart | \"2099-07-01T10:00:00Z\"", "periodStart | \"2099-07-01\"",
        "periodStart | 5", "periodEnd | \"2099-13-01T10:00\"", "periodEnd | \"2099-02-30T10:00\"",
        "periodEnd | \"2099-07-01T12:00+01:00\"", "serviceDate | \"2099-02-30\"",
        "serviceDate | \"2099-12-03T10:00\"", "delayMinutes | 5.5", "delayMinutes | 5.0", "delayMinutes | \"many\"",
        "delayMinutes | 99999999999", "affectedStopIds | \"stop-mercado\"", "notice | {}"
    })
    void valueOfTheWrongTypeIsRefusedByField(String field, String value) throws Exception {
        int before = count();
        String body = "{\"requestId\":\"" + UUID.randomUUID() + "\",\"type\":\"DELAY\",\"scope\":\"LINE\","
                + "\"lineId\":\"line-1\",\"" + field + "\":" + value + "}";

        create(staff, body).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[*].field", contains(field)));
        assertThat(count()).isEqualTo(before);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{", "[]", "\"x\"", "", "null"})
    void malformedBodyIsRefused(String body) throws Exception {
        create(staff, body).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void everyWrongFieldIsListed() throws Exception {
        create(staff, "{}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[*].field", contains("requestId", "type", "scope")));
    }

    private String createdId() throws Exception {
        String body = create(staff, lineDelay(UUID.randomUUID(), 10)).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.disruptionId");
    }

    private ResultActions create(String authorization, String body) throws Exception {
        var request = post(PATH).contentType(MediaType.APPLICATION_JSON).content(body);
        return mockMvc.perform(authorization == null ? request : request.header("Authorization", authorization));
    }

    private ResultActions close(String authorization, String id) throws Exception {
        var request = post(PATH + "/" + id + "/closure");
        return mockMvc.perform(authorization == null ? request : request.header("Authorization", authorization));
    }

    private ResultActions list(String authorization) throws Exception {
        var request = get(PATH);
        return mockMvc.perform(authorization == null ? request : request.header("Authorization", authorization));
    }

    private int count() {
        return jdbc.sql("SELECT COUNT(*) FROM disruption").query(Integer.class).single();
    }

    private static String lineDelay(UUID key, int minutes) {
        return """
                {"requestId":"%s","type":"DELAY","scope":"LINE","lineId":"line-1","periodStart":"2099-07-01T10:00",
                 "periodEnd":"2099-07-01T12:00","delayMinutes":%d,"notice":"Road <b>works</b>."}"""
                .formatted(key, minutes);
    }

    private String bearer(Profile profile) {
        Account account = new Account(UUID.randomUUID(), "d-" + UUID.randomUUID() + "@example.test", "Operations",
                "$2a$10$notused", profile, OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS));
        accounts.insert(account);
        return "Bearer " + tokens.issue(account).value();
    }
}
