package metro.ticketing.occupancy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.ExpectedCount.times;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withResourceNotFound;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.time.Duration;
import java.time.LocalDate;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.json.JsonMapper;

/**
 * The synchronous call of ticketing to core (tech-stack.md: timeout, retry and circuit breaker; 008 research R-04):
 * a passing failure is retried, a refusal is an answer, and a core that keeps failing is not called for a while.
 */
class CoreTripCatalogueTest {

    private static final LocalDate THURSDAY = LocalDate.of(2026, 12, 3);
    private static final String URL =
            "http://core/api/v2/lines/line-1/timetables?directionId=outbound&serviceDayType=WEEKDAY";
    private static final String TRIPS = "{\"trips\":[{\"tripId\":\"t-1\"},{\"tripId\":\"t-2\"}]}";

    /** Two attempts 10 ms apart; the circuit opens after 4 calls with half of them failing, for 200 ms. */
    private static final CoreCallPolicy POLICY =
            new CoreCallPolicy(2, Duration.ofMillis(10), 4, 4, 50f, Duration.ofMillis(200));

    private MockRestServiceServer core;
    private CoreTripCatalogue catalogue;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://core");
        core = MockRestServiceServer.bindTo(builder).build();
        catalogue = new CoreTripCatalogue(builder.build(), JsonMapper.builder().build(), Duration.ZERO, POLICY);
    }

    private boolean exists(String tripId) {
        return catalogue.exists("line-1", "outbound", THURSDAY, tripId);
    }

    @Test
    void retriesAPassingFailureOfCore() {
        core.expect(once(), requestTo(URL)).andRespond(withServerError());
        core.expect(once(), requestTo(URL)).andRespond(withSuccess(TRIPS, MediaType.APPLICATION_JSON));

        assertThat(exists("t-1")).isTrue();
        core.verify();
    }

    @Test
    void takesARefusalAsTheAnswerWithoutRetrying() {
        core.expect(once(), requestTo(URL)).andRespond(withResourceNotFound());

        assertThat(exists("t-1")).isFalse();
        core.verify();
    }

    @Test
    void givesUpAfterTheLastAttemptAsAPassingFailure() {
        core.expect(times(2), requestTo(URL)).andRespond(withServerError());

        assertThatThrownBy(() -> exists("t-1")).isInstanceOf(TripCatalogue.CoreUnavailableException.class);
        core.verify();
    }

    @Test
    void stopsCallingCoreWhileItKeepsFailingAndTriesAgainLater() throws InterruptedException {
        // Two validations, two attempts each: four failed calls open the circuit.
        core.expect(times(4), requestTo(URL)).andRespond(withServerError());
        for (int i = 0; i < 2; i++) {
            assertThatThrownBy(() -> exists("t-1")).isInstanceOf(TripCatalogue.CoreUnavailableException.class);
        }
        core.verify();

        // Open: the next validation fails at once, without a request to core (the message is retried later).
        core.reset();
        assertThatThrownBy(() -> exists("t-1")).isInstanceOf(TripCatalogue.CoreUnavailableException.class);
        core.verify();

        // After the wait, one trial call goes through; core answers, so the circuit closes again.
        Thread.sleep(250);
        core.expect(once(), requestTo(URL)).andRespond(withSuccess(TRIPS, MediaType.APPLICATION_JSON));
        assertThat(exists("t-2")).isTrue();
        core.verify();
    }

    @Test
    void answersFromItsCacheWithoutCallingCore() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://core");
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        CoreTripCatalogue cached =
                new CoreTripCatalogue(builder.build(), JsonMapper.builder().build(), Duration.ofMinutes(10), POLICY);
        server.expect(once(), requestTo(URL)).andRespond(withSuccess(TRIPS, MediaType.APPLICATION_JSON));

        assertThat(cached.exists("line-1", "outbound", THURSDAY, "t-1")).isTrue();
        assertThat(cached.exists("line-1", "outbound", THURSDAY, "t-9")).isFalse();
        server.verify();
    }
}
