package metro.ticketing.tickets;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import metro.ticketing.ContainersSupport;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/** 006 T006: the public list of types on sale (FR-001, FR-002; tickets-api.yaml). Every test is rolled back. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class TicketTypesTest {

    @DynamicPropertySource
    static void containers(DynamicPropertyRegistry registry) {
        ContainersSupport.register(registry);
    }

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JdbcClient jdbc;

    @Test
    void anyoneSeesTheTypesOnSaleWithPriceValidityConditionsAndTrips() throws Exception {
        mvc.perform(get("/api/v1/ticket-types"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].code").value("SINGLE"))
                .andExpect(jsonPath("$[0].name").value("Single ticket"))
                .andExpect(jsonPath("$[0].priceCents").value(150))
                .andExpect(jsonPath("$[0].conditions").isNotEmpty())
                .andExpect(jsonPath("$[0].validity").value("THIRTY_DAYS_FROM_PURCHASE"))
                .andExpect(jsonPath("$[0].permittedTrips").value("ONE"))
                .andExpect(jsonPath("$[1].code").value("PASS_24H"))
                .andExpect(jsonPath("$[1].validity").value("TWENTY_FOUR_HOURS_FROM_FIRST_VALIDATION"))
                .andExpect(jsonPath("$[1].permittedTrips").value("UNLIMITED"));
    }

    @Test
    void theStaffFieldsAreNotPublic() throws Exception {
        mvc.perform(get("/api/v1/ticket-types"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].version").doesNotExist())
                .andExpect(jsonPath("$[0].onSale").doesNotExist());
    }

    @Test
    void aTypeThatIsNotOnSaleIsNotListed() throws Exception {
        jdbc.sql("UPDATE ticket_type SET on_sale = FALSE WHERE code = 'SINGLE'").update();

        mvc.perform(get("/api/v1/ticket-types"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].code").value("PASS_24H"));
    }
}
