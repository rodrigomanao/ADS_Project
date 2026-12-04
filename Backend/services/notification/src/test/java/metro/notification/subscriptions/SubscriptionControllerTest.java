package metro.notification.subscriptions;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.net.URI;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;
import metro.notification.TestTokens;
import metro.notification.network.TargetKind;
import metro.notification.security.ApiException;
import metro.notification.security.ErrorCode;
import metro.notification.security.ErrorResponseWriter;
import metro.notification.security.SecurityConfig;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.CannotGetJdbcConnectionException;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;

/** 009 T014: subscriptions and preferences over HTTP (notification-api.yaml; FR-020; SC-004; research P-02). */
@WebMvcTest({SubscriptionController.class, PreferenceController.class})
@Import({SecurityConfig.class, ErrorResponseWriter.class})
class SubscriptionControllerTest {

    private static final UUID ACCOUNT = UUID.fromString(TestTokens.ACCOUNT);
    private static final String OTHER = "00000000-0000-0000-0000-0000000000ff";
    private static final Subscription LINE =
            new Subscription(TargetKind.LINE, "l1", "República – Serpins", Instant.parse("2026-12-03T10:00:00Z"));
    private static final String LINE_JSON = "{\"kind\":\"LINE\",\"targetId\":\"l1\",\"label\":\"República – Serpins\","
            + "\"createdAt\":\"2026-12-03T10:00:00Z\"}";

    @DynamicPropertySource
    static void key(DynamicPropertyRegistry registry) {
        registry.add("metro.jwt.public-key", TestTokens::publicKeyPem);
    }

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private SubscriptionService subscriptions;

    @MockitoBean
    private PreferenceRepository preferences;

    static Stream<AbstractMockHttpServletRequestBuilder<?>> operations() {
        return Stream.of(get("/api/v1/subscriptions"), put("/api/v1/subscriptions/lines/l1"),
                delete("/api/v1/subscriptions/lines/l1"), get("/api/v1/preferences"),
                put("/api/v1/preferences/DELAY").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":true}"));
    }

    @ParameterizedTest
    @MethodSource("operations")
    void aVisitorIsNotSignedIn(AbstractMockHttpServletRequestBuilder<?> operation) throws Exception {
        mvc.perform(operation).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
        verifyNoInteractions(subscriptions, preferences);
    }

    @ParameterizedTest
    @MethodSource("operations")
    void staffIsNotAllowed(AbstractMockHttpServletRequestBuilder<?> operation) throws Exception {
        mvc.perform(operation.header("Authorization", "Bearer " + TestTokens.token("STAFF")))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        verifyNoInteractions(subscriptions, preferences);
    }

    @Test
    void listsTheCallersOwn() throws Exception {
        when(subscriptions.active(ACCOUNT)).thenReturn(List.of(LINE));

        as(get("/api/v1/subscriptions")).andExpect(status().isOk())
                .andExpect(content().json("[" + LINE_JSON + "]", JsonCompareMode.STRICT));
        mvc.perform(get("/api/v1/subscriptions").header("Authorization", "Bearer " + TestTokens.passenger(OTHER)))
                .andExpect(status().isOk()).andExpect(content().json("[]", JsonCompareMode.STRICT));
    }

    @ParameterizedTest
    @CsvSource({"true, 201", "false, 200"})
    void subscribes(boolean created, int status) throws Exception {
        when(subscriptions.subscribe(ACCOUNT, TargetKind.LINE, "l1"))
                .thenReturn(new SubscriptionService.Result(LINE, created));

        as(put("/api/v1/subscriptions/lines/l1")).andExpect(status().is(status))
                .andExpect(content().json(LINE_JSON, JsonCompareMode.STRICT));
    }

    @ParameterizedTest
    @CsvSource({"lines, LINE", "stops, STOP", "trips, TRIP"})
    void theKindIsInTheAddress(String path, TargetKind kind) throws Exception {
        when(subscriptions.subscribe(any(), any(), any())).thenReturn(new SubscriptionService.Result(LINE, true));

        as(put("/api/v1/subscriptions/" + path + "/x")).andExpect(status().isCreated());
        verify(subscriptions).subscribe(ACCOUNT, kind, "x");
        as(delete("/api/v1/subscriptions/" + path + "/x")).andExpect(status().isNoContent())
                .andExpect(content().string(""));
        verify(subscriptions).cancel(ACCOUNT, kind, "x");
    }

    @ParameterizedTest
    @ValueSource(strings = {"LINE", "line", "LINES", "routes", "secretish"})
    void anUnknownKindIsRefused(String kind) throws Exception {
        for (var operation : List.of(put("/api/v1/subscriptions/" + kind + "/x"),
                delete("/api/v1/subscriptions/" + kind + "/x"))) {
            invalid(as(operation), "kind").andExpect(content().string(not(containsString("secretish"))));
        }
        verifyNoInteractions(subscriptions);
    }

    @Test
    void anEncodedIdentifierIsDecodedOnce() throws Exception {
        when(subscriptions.subscribe(any(), any(), any())).thenReturn(new SubscriptionService.Result(LINE, true));

        as(put(URI.create("/api/v1/subscriptions/stops/S%C3%A3o%20Jos%C3%A9%3Fa"))).andExpect(status().isCreated());
        verify(subscriptions).subscribe(ACCOUNT, TargetKind.STOP, "São José?a");
    }

    @Test
    void anIdentifierThatCannotBeStoredDoesNotExist() throws Exception {
        String tooLong = "x".repeat(256);

        as(put("/api/v1/subscriptions/lines/" + tooLong)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TARGET_NOT_FOUND"));
        as(delete("/api/v1/subscriptions/lines/" + tooLong)).andExpect(status().isNoContent());
        verifyNoInteractions(subscriptions);
    }

    @ParameterizedTest
    @CsvSource({"TARGET_NOT_FOUND, 404", "NETWORK_UNAVAILABLE, 503", "SERVICE_UNAVAILABLE, 503"})
    void refusalsOfSubscribing(ErrorCode code, int status) throws Exception {
        when(subscriptions.subscribe(any(), any(), any())).thenThrow(new ApiException(code));

        as(put("/api/v1/subscriptions/lines/l1")).andExpect(status().is(status))
                .andExpect(jsonPath("$.code").value(code.name()))
                .andExpect(jsonPath("$.correlationId").isNotEmpty());
    }

    @Test
    void givesThePreferences() throws Exception {
        when(preferences.of(ACCOUNT)).thenReturn(List.of(new Preference(ChangeType.DELAY, true),
                new Preference(ChangeType.STOP, false)));

        as(get("/api/v1/preferences")).andExpect(status().isOk()).andExpect(content().json("""
                [{"changeType":"DELAY","enabled":true},{"changeType":"STOP","enabled":false}]
                """, JsonCompareMode.STRICT));
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void savesAPreference(boolean enabled) throws Exception {
        when(preferences.set(ACCOUNT, ChangeType.DIVERSION, enabled))
                .thenReturn(new Preference(ChangeType.DIVERSION, enabled));

        as(body(put("/api/v1/preferences/DIVERSION"), "{\"enabled\":" + enabled + "}")).andExpect(status().isOk())
                .andExpect(content().json("{\"changeType\":\"DIVERSION\",\"enabled\":" + enabled + "}",
                        JsonCompareMode.STRICT));
    }

    /** 009 T049, C-16: timetable changes have a preference too. */
    @Test
    void savesThePreferenceOfTimetableChanges() throws Exception {
        when(preferences.set(ACCOUNT, ChangeType.SCHEDULE, false))
                .thenReturn(new Preference(ChangeType.SCHEDULE, false));

        as(body(put("/api/v1/preferences/SCHEDULE"), "{\"enabled\":false}")).andExpect(status().isOk())
                .andExpect(content().json("{\"changeType\":\"SCHEDULE\",\"enabled\":false}",
                        JsonCompareMode.STRICT));
    }

    @ParameterizedTest
    @ValueSource(strings = {"delay", "TIMETABLE", "0", "secretish"})
    void anUnknownTypeIsRefused(String type) throws Exception {
        invalid(as(body(put("/api/v1/preferences/" + type), "{\"enabled\":true}")), "changeType")
                .andExpect(content().string(not(containsString("secretish"))));
        verifyNoInteractions(preferences);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"enabled\":null}", "{\"enabled\":\"true\"}", "{\"enabled\":\"\"}",
        "{\"enabled\":1}", "{\"enabled\":[true]}", "{\"enabled\":{}}", "{\"enabled\":\"secretish\"}"})
    void enabledMustBeABoolean(String body) throws Exception {
        invalid(as(body(put("/api/v1/preferences/DELAY"), body)), "enabled")
                .andExpect(content().string(not(containsString("secretish"))));
        verifyNoInteractions(preferences);
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "{", "[]", "null", "true", "{not json"})
    void aMalformedBodyIsRefused(String body) throws Exception {
        as(body(put("/api/v1/preferences/DELAY"), body)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        verifyNoInteractions(preferences);
    }

    @Test
    void theDatabaseDownIsServiceUnavailable() throws Exception {
        CannotGetJdbcConnectionException down = new CannotGetJdbcConnectionException("jdbc: url");
        when(subscriptions.active(any())).thenThrow(down);
        when(subscriptions.subscribe(any(), any(), any())).thenThrow(down);
        doThrow(down).when(subscriptions).cancel(any(), any(), any());
        when(preferences.of(any())).thenThrow(down);
        when(preferences.set(any(), eq(ChangeType.DELAY), anyBoolean())).thenThrow(down);

        for (AbstractMockHttpServletRequestBuilder<?> operation : operations().toList()) {
            as(operation).andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.code").value("SERVICE_UNAVAILABLE"))
                    .andExpect(content().string(not(containsString("jdbc:"))));
        }
    }

    private ResultActions as(AbstractMockHttpServletRequestBuilder<?> request) throws Exception {
        return mvc.perform(request.header("Authorization", "Bearer " + TestTokens.token("PASSENGER")));
    }

    private static AbstractMockHttpServletRequestBuilder<?> body(AbstractMockHttpServletRequestBuilder<?> request,
            String body) {
        return request.contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private static ResultActions invalid(ResultActions answer, String field) throws Exception {
        return answer.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors", hasSize(1)))
                .andExpect(jsonPath("$.fieldErrors[0].field").value(field));
    }
}
