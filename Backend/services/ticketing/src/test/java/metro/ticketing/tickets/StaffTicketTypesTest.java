package metro.ticketing.tickets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import metro.ticketing.ContainersSupport;
import metro.ticketing.TestTokens;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/** 006 T019: staff maintain the ticket types (FR-006, FR-012 to FR-015; SC-002, SC-004). Rolled back. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class StaffTicketTypesTest {

    private static final String PATH = "/api/v1/staff/ticket-types";

    @DynamicPropertySource
    static void containers(DynamicPropertyRegistry registry) {
        ContainersSupport.register(registry);
    }

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private JsonMapper json;

    @Autowired
    private PurchaseService purchases;

    @Test
    void staffSeeBothTypesOnSaleOrNot() throws Exception {
        jdbc.sql("UPDATE ticket_type SET on_sale = FALSE WHERE code = 'SINGLE'").update();

        mvc.perform(get(PATH).header("Authorization", bearer("STAFF")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].code").value("SINGLE"))
                .andExpect(jsonPath("$[0].onSale").value(false))
                .andExpect(jsonPath("$[0].version").value(1))
                .andExpect(jsonPath("$[0].updatedAt").isNotEmpty())
                .andExpect(jsonPath("$[0].validity").value("THIRTY_DAYS_FROM_PURCHASE"))
                .andExpect(jsonPath("$[0].permittedTrips").value("ONE"))
                .andExpect(jsonPath("$[1].code").value("PASS_24H"))
                .andExpect(jsonPath("$[1].onSale").value(true));
    }

    @Test
    void aChangeIsSavedTrimmedWithANewVersionAndReachesPassengers() throws Exception {
        send("STAFF", "SINGLE", change("name", "  Urban ticket ", "priceCents", 175, "conditions", " One trip. "))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Urban ticket"))
                .andExpect(jsonPath("$.priceCents").value(175))
                .andExpect(jsonPath("$.conditions").value("One trip."))
                .andExpect(jsonPath("$.onSale").value(true))
                .andExpect(jsonPath("$.version").value(2));

        mvc.perform(get("/api/v1/ticket-types"))
                .andExpect(jsonPath("$[0].name").value("Urban ticket"))
                .andExpect(jsonPath("$[0].priceCents").value(175));
    }

    @Test
    void aTypeCanLeaveSaleAndReturn() throws Exception {
        send("STAFF", "SINGLE", change("onSale", false)).andExpect(status().isOk());
        mvc.perform(get("/api/v1/ticket-types")).andExpect(jsonPath("$", hasSize(1)));

        send("STAFF", "SINGLE", change("onSale", true, "version", 2)).andExpect(status().isOk());
        mvc.perform(get("/api/v1/ticket-types")).andExpect(jsonPath("$", hasSize(2)));
    }

    @ParameterizedTest
    @CsvSource(nullValues = "null", value = {
        "name, null", "name, ''", "name, '   '",
        "priceCents, null", "priceCents, 0", "priceCents, -1", "priceCents, 100001",
        "conditions, null", "conditions, ' '",
        "onSale, null", "version, null"
    })
    void anInvalidFieldIsNamedAndNothingChanges(String field, String value) throws Exception {
        Object invalid = value == null || !field.equals("priceCents") ? value : Integer.valueOf(value);
        send("STAFF", "SINGLE", change(field, invalid))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors", hasSize(1)))
                .andExpect(jsonPath("$.fieldErrors[0].field").value(field));
        assertThat(version("SINGLE")).isEqualTo(1);
    }

    @Test
    void textsOverTheLimitAndADecimalPriceAreRefused() throws Exception {
        for (Map<String, Object> body : List.of(change("name", "x".repeat(101)),
                change("conditions", "x".repeat(1001)), change("priceCents", 150.5))) {
            send("STAFF", "SINGLE", body).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        }
        assertThat(version("SINGLE")).isEqualTo(1);
    }

    @Test
    void theLimitsAreAccepted() throws Exception {
        send("STAFF", "SINGLE", change("name", "x".repeat(100), "conditions", "y".repeat(1000), "priceCents", 100000))
                .andExpect(status().isOk());
        send("STAFF", "SINGLE", change("priceCents", 1, "version", 2)).andExpect(status().isOk());
    }

    @Test
    void theValidityCannotBeChanged() throws Exception {
        send("STAFF", "SINGLE", change("validity", "TWENTY_FOUR_HOURS_FROM_FIRST_VALIDATION", "permittedTrips",
                "UNLIMITED", "code", "PASS_24H"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("SINGLE"))
                .andExpect(jsonPath("$.validity").value("THIRTY_DAYS_FROM_PURCHASE"))
                .andExpect(jsonPath("$.permittedTrips").value("ONE"));
    }

    @Test
    void anOutdatedVersionIsRefused() throws Exception {
        send("STAFF", "SINGLE", change("priceCents", 175)).andExpect(status().isOk());

        send("STAFF", "SINGLE", change("priceCents", 200))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TICKET_TYPE_CHANGED"));
        assertThat(price("SINGLE")).isEqualTo(175);
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void ofSeveralChangesAtOnceOnlyOneIsSaved() throws Exception {
        try (ExecutorService pool = Executors.newFixedThreadPool(5)) {
            CountDownLatch start = new CountDownLatch(1);
            List<Future<Integer>> answers = new ArrayList<>();
            for (int i = 0; i < 5; i++) {
                int price = 200 + i;
                answers.add(pool.submit(() -> {
                    start.await();
                    return send("STAFF", "SINGLE", change("priceCents", price)).andReturn().getResponse().getStatus();
                }));
            }
            start.countDown();
            List<Integer> statuses = new ArrayList<>();
            for (Future<Integer> answer : answers) {
                statuses.add(answer.get());
            }
            assertThat(statuses).containsExactlyInAnyOrder(200, 409, 409, 409, 409);
            assertThat(version("SINGLE")).isEqualTo(2);
        } finally {
            jdbc.sql("UPDATE ticket_type SET price_cents = 150, version = 1, conditions = 'One journey. "
                    + "Expires 30 days after purchase if unused. No transfers.' WHERE code = 'SINGLE'").update();
        }
    }

    @Test
    void anUnknownTypeIsNotFound() throws Exception {
        send("STAFF", "MONTHLY", change())
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("TICKET_TYPE_NOT_FOUND"));
    }

    @Test
    void earlierTicketsKeepWhatWasBought() throws Exception {
        UUID account = UUID.randomUUID();
        Ticket earlier = purchases.buy(account, new PurchaseRequest(UUID.randomUUID(), "SINGLE", 150)).ticket();

        send("STAFF", "SINGLE", change("name", "Urban ticket", "priceCents", 175, "conditions", "New conditions.",
                "onSale", false)).andExpect(status().isOk());

        assertThat(jdbc.sql("SELECT type_name || '|' || price_paid_cents || '|' || conditions "
                        + "FROM ticket WHERE id = :id")
                .param("id", earlier.id()).query(String.class).single())
                .isEqualTo("Single ticket|150|One journey. Expires 30 days after purchase if unused. No transfers.");
    }

    @Test
    void theNextPurchaseUsesTheNewPrice() throws Exception {
        send("STAFF", "SINGLE", change("priceCents", 175)).andExpect(status().isOk());

        Ticket next = purchases.buy(UUID.randomUUID(), new PurchaseRequest(UUID.randomUUID(), "SINGLE", 175)).ticket();
        assertThat(next.pricePaidCents()).isEqualTo(175);
    }

    @Test
    void aVisitorIsNotSignedInAndAPassengerIsNotAllowed() throws Exception {
        mvc.perform(get(PATH)).andExpect(status().isUnauthorized());
        mvc.perform(put(PATH + "/SINGLE").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(change()))).andExpect(status().isUnauthorized());
        mvc.perform(get(PATH).header("Authorization", bearer("PASSENGER"))).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        send("PASSENGER", "SINGLE", change("priceCents", 1)).andExpect(status().isForbidden());
        assertThat(price("SINGLE")).isEqualTo(150);
    }

    /** A valid change of version 1, with the given fields replaced. */
    private static Map<String, Object> change(Object... fields) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("name", "Single ticket");
        body.put("priceCents", 150);
        body.put("conditions", "One journey.");
        body.put("onSale", true);
        body.put("version", 1);
        for (int i = 0; i < fields.length; i += 2) {
            body.put((String) fields[i], fields[i + 1]);
        }
        return body;
    }

    private ResultActions send(String profile, String code, Map<String, Object> body) throws Exception {
        return mvc.perform(put(PATH + "/" + code).header("Authorization", bearer(profile))
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)));
    }

    private static String bearer(String profile) {
        return "Bearer " + TestTokens.token(profile);
    }

    private int version(String code) {
        return jdbc.sql("SELECT version FROM ticket_type WHERE code = :code").param("code", code)
                .query(Integer.class).single();
    }

    private int price(String code) {
        return jdbc.sql("SELECT price_cents FROM ticket_type WHERE code = :code").param("code", code)
                .query(Integer.class).single();
    }
}
