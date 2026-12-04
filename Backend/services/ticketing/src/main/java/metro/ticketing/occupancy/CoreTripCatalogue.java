package metro.ticketing.occupancy;

import io.github.resilience4j.circuitbreaker.CallNotPermittedException;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import io.github.resilience4j.retry.Retry;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Asks core's public timetable API (feature 003, {@code GET /api/v2/lines/{lineId}/timetables}) which trips a line
 * and direction run on a service day type, and keeps the answer for a while (research R-04). ticketing never reads
 * core's tables (TD-02).
 *
 * <p>The call has a timeout, a short retry and a circuit breaker (tech-stack.md; {@link CoreCallPolicy}). While core
 * keeps failing, the circuit is open and validations fail at once without calling core; the listener then leaves
 * the message to RabbitMQ, which redelivers it later (008 research R-04), so no validation is lost.
 *
 * <p>Limitation: core answers with the timetable version in effect today, so a validation of a past day that ran
 * on another version could be rejected. Only one version exists in this delivery.
 */
@Component
public class CoreTripCatalogue implements TripCatalogue {

    private record Cached(Map<String, ScheduledTrip> trips, Instant until) {
    }

    private static final Logger LOG = LoggerFactory.getLogger(CoreTripCatalogue.class);

    private final RestClient core;
    private final Retry retry;
    private final CircuitBreaker circuit;
    private final JsonMapper json;
    private final Duration keep;
    private final Clock clock;
    private final Map<String, Cached> cache = new ConcurrentHashMap<>();

    @Autowired
    public CoreTripCatalogue(@Value("${metro.core.base-url}") String baseUrl,
            @Value("${metro.core.timeout:2s}") Duration timeout, @Value("${metro.core.cache:10m}") Duration keep,
            @Value("${metro.core.retry.max-attempts:2}") int maxAttempts,
            @Value("${metro.core.retry.wait:200ms}") Duration retryWait,
            @Value("${metro.core.circuit.window:10}") int window,
            @Value("${metro.core.circuit.minimum-calls:5}") int minimumCalls,
            @Value("${metro.core.circuit.failure-rate:50}") float failureRate,
            @Value("${metro.core.circuit.open-wait:30s}") Duration openWait,
            JsonMapper json) {
        this(client(baseUrl, timeout), json, keep,
                new CoreCallPolicy(maxAttempts, retryWait, window, minimumCalls, failureRate, openWait));
    }

    CoreTripCatalogue(RestClient core, JsonMapper json, Duration keep, CoreCallPolicy policy) {
        this.core = core;
        this.json = json;
        this.keep = keep;
        this.clock = Clock.systemUTC();
        this.retry = policy.retry("core-timetables");
        this.circuit = policy.circuitBreaker("core-timetables");
        circuit.getEventPublisher().onStateTransition(event -> LOG.warn("Calls to core's timetables: circuit {}",
                event.getStateTransition()));
    }

    private static RestClient client(String baseUrl, Duration timeout) {
        SimpleClientHttpRequestFactory requests = new SimpleClientHttpRequestFactory();
        requests.setConnectTimeout(timeout);
        requests.setReadTimeout(timeout);
        return RestClient.builder().baseUrl(baseUrl).requestFactory(requests).build();
    }

    @Override
    public Optional<ScheduledTrip> trip(String lineId, String directionId, LocalDate serviceDate, String tripId) {
        String dayType = ServiceDays.typeOf(serviceDate);
        String key = lineId + "|" + directionId + "|" + dayType;
        Cached cached = cache.get(key);
        if (cached == null || cached.until().isBefore(clock.instant())) {
            cached = new Cached(load(lineId, directionId, dayType), clock.instant().plus(keep));
            cache.put(key, cached);
        }
        return Optional.ofNullable(cached.trips().get(tripId));
    }

    /** Asks core through the circuit breaker, retrying a passing failure; an open circuit is a passing failure. */
    private Map<String, ScheduledTrip> load(String lineId, String directionId, String dayType) {
        Supplier<Map<String, ScheduledTrip>> call = () -> ask(lineId, directionId, dayType);
        try {
            return Retry.decorateSupplier(retry, CircuitBreaker.decorateSupplier(circuit, call)).get();
        } catch (CallNotPermittedException e) {
            throw new CoreUnavailableException("core's timetables are not asked while core keeps failing", e);
        }
    }

    private Map<String, ScheduledTrip> ask(String lineId, String directionId, String dayType) {
        String body;
        try {
            body = core.get()
                    .uri("/api/v2/lines/{lineId}/timetables?directionId={directionId}&serviceDayType={dayType}",
                            lineId, directionId, dayType)
                    .retrieve()
                    .body(String.class);
        } catch (HttpClientErrorException e) {
            // 404 or 400: the line or direction does not exist, so no trip of it does.
            return Map.of();
        } catch (RestClientException e) {
            throw new CoreUnavailableException("core's timetables could not be read", e);
        }
        Map<String, ScheduledTrip> trips = new HashMap<>();
        JsonNode list = body == null ? null : json.readTree(body).get("trips");
        if (list != null && list.isArray()) {
            for (JsonNode trip : list) {
                JsonNode id = trip.get("tripId");
                if (id != null && id.isString()) {
                    trips.put(id.asString(), new ScheduledTrip(id.asString(), stops(trip.get("stops"))));
                }
            }
        }
        return Map.copyOf(trips);
    }

    /** The stops of a trip; a stop without an identifier or a readable time is left out. */
    private static List<ScheduledStop> stops(JsonNode list) {
        List<ScheduledStop> stops = new ArrayList<>();
        if (list == null || !list.isArray()) {
            return stops;
        }
        for (JsonNode stop : list) {
            JsonNode id = stop.get("stopId");
            JsonNode time = stop.get("scheduledTime");
            JsonNode offset = stop.get("dayOffset");
            if (id == null || !id.isString() || time == null || !time.isString()) {
                continue;
            }
            try {
                stops.add(new ScheduledStop(id.asString(), LocalTime.parse(time.asString()),
                        offset != null && offset.isNumber() ? offset.asInt() : 0));
            } catch (DateTimeParseException e) {
                LOG.warn("Stop {} of trip with an unreadable time in core's timetable", id.asString());
            }
        }
        return stops;
    }
}
