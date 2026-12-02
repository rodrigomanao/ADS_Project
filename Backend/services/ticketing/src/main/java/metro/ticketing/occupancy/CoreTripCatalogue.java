package metro.ticketing.occupancy;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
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
 * <p>Limitation: core answers with the timetable version in effect today, so a validation of a past day that ran
 * on another version could be rejected. Only one version exists in this delivery.
 */
@Component
public class CoreTripCatalogue implements TripCatalogue {

    private record Cached(Set<String> tripIds, Instant until) {
    }

    private final RestClient core;
    private final JsonMapper json;
    private final Duration keep;
    private final Clock clock;
    private final Map<String, Cached> cache = new ConcurrentHashMap<>();

    public CoreTripCatalogue(@Value("${metro.core.base-url}") String baseUrl,
            @Value("${metro.core.timeout:2s}") Duration timeout, @Value("${metro.core.cache:10m}") Duration keep,
            JsonMapper json) {
        SimpleClientHttpRequestFactory requests = new SimpleClientHttpRequestFactory();
        requests.setConnectTimeout(timeout);
        requests.setReadTimeout(timeout);
        this.core = RestClient.builder().baseUrl(baseUrl).requestFactory(requests).build();
        this.json = json;
        this.keep = keep;
        this.clock = Clock.systemUTC();
    }

    @Override
    public boolean exists(String lineId, String directionId, LocalDate serviceDate, String tripId) {
        String dayType = ServiceDays.typeOf(serviceDate);
        String key = lineId + "|" + directionId + "|" + dayType;
        Cached cached = cache.get(key);
        if (cached == null || cached.until().isBefore(clock.instant())) {
            cached = new Cached(load(lineId, directionId, dayType), clock.instant().plus(keep));
            cache.put(key, cached);
        }
        return cached.tripIds().contains(tripId);
    }

    private Set<String> load(String lineId, String directionId, String dayType) {
        String body;
        try {
            body = core.get()
                    .uri("/api/v2/lines/{lineId}/timetables?directionId={directionId}&serviceDayType={dayType}",
                            lineId, directionId, dayType)
                    .retrieve()
                    .body(String.class);
        } catch (HttpClientErrorException e) {
            // 404 or 400: the line or direction does not exist, so no trip of it does.
            return Set.of();
        } catch (RestClientException e) {
            throw new CoreUnavailableException("core's timetables could not be read", e);
        }
        Set<String> trips = new HashSet<>();
        JsonNode list = body == null ? null : json.readTree(body).get("trips");
        if (list != null && list.isArray()) {
            for (JsonNode trip : list) {
                JsonNode id = trip.get("tripId");
                if (id != null && id.isString()) {
                    trips.add(id.asString());
                }
            }
        }
        return Set.copyOf(trips);
    }
}
