package metro.notification.network;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Reads lines, stops and timetables from core's public v2 operations (features 001 and 003; research P-03). Calls go in
 * parallel, each with its own limit and all of them with another; answers are kept for a while, failures never. Only
 * identifiers that core gave are put in an address.
 */
@Component
public class CoreNetwork implements Network {

    private static final ZoneId ZONE = ZoneId.of("Europe/Lisbon");
    private static final int LABEL_LENGTH = 500;
    private static final Pattern TIME = Pattern.compile("([01]\\d|2[0-3]):[0-5]\\d");
    private static final Map<String, String> DAY_NAMES = Map.of(
            "WEEKDAY", "weekdays", "SATURDAY", "Saturdays", "SUNDAY_OR_HOLIDAY", "Sundays and holidays");

    private record Line(String id, String name, List<TargetCopy.DirectionName> directions) {
    }

    private record Stop(String id, String name) {
    }

    private record Call(Stop stop, String time, int dayOffset) {
    }

    private record Trip(String id, TargetCopy.DirectionName direction, String dayType, List<Call> calls) {

        boolean callsAt(String stopId) {
            return calls.stream().anyMatch(call -> call.stop().id().equals(stopId));
        }
    }

    private record Kept(CompletableFuture<?> answer, Instant asked, Instant until) {

        /** Not on another day: core answers with the timetable of its day (P-11). */
        boolean usable(Instant now) {
            return now.isBefore(until)
                    && now.atZone(ZONE).toLocalDate().equals(asked.atZone(ZONE).toLocalDate());
        }
    }

    /** The time left for all the calls of one search. */
    private final class Deadline {

        private final long end = System.nanoTime() + total.toNanos();

        <T> T wait(CompletableFuture<T> answer) {
            try {
                return answer.get(Math.max(0, end - System.nanoTime()), TimeUnit.NANOSECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new NetworkUnavailableException("interrupted while core was asked", e);
            } catch (ExecutionException | TimeoutException e) {
                throw new NetworkUnavailableException("core's network could not be read", e);
            }
        }

        <T> List<T> waitAll(List<CompletableFuture<List<T>>> answers) {
            return answers.stream().map(this::wait).flatMap(List::stream).toList();
        }
    }

    private final HttpClient http;
    private final String baseUrl;
    private final Duration timeout;
    private final Duration total;
    private final Duration keep;
    private final JsonMapper json;
    private final Clock clock;
    private final Map<String, Kept> kept = new ConcurrentHashMap<>();

    public CoreNetwork(@Value("${metro.core.base-url}") String baseUrl,
            @Value("${metro.core.timeout}") Duration timeout, @Value("${metro.core.total-timeout}") Duration total,
            @Value("${metro.core.cache}") Duration keep, JsonMapper json, Clock clock) {
        this.http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(timeout).build();
        this.baseUrl = baseUrl.replaceAll("/+$", "");
        this.timeout = timeout;
        this.total = total;
        this.keep = keep;
        this.json = json;
        this.clock = clock;
    }

    @Override
    public Optional<TargetCopy> find(TargetKind kind, String targetId) {
        Deadline deadline = new Deadline();
        List<Line> lines = deadline.wait(lines());
        return switch (kind) {
            case LINE -> line(lines, targetId, deadline);
            case STOP -> stop(lines, targetId, deadline);
            case TRIP -> trip(lines, targetId, deadline);
        };
    }

    private Optional<TargetCopy> line(List<Line> lines, String id, Deadline deadline) {
        return lines.stream().filter(line -> line.id().equals(id)).findFirst().map(line -> {
            List<Stop> stops = stopsOf(line, deadline);
            return new TargetCopy(label(line.name()), List.of(id), ids(stops), List.of(),
                    copy(List.of(line), stops, null, null));
        });
    }

    private Optional<TargetCopy> stop(List<Line> lines, String id, Deadline deadline) {
        Map<TargetCopy.DirectionName, CompletableFuture<List<Stop>>> asked = new LinkedHashMap<>();
        lines.forEach(line -> line.directions().forEach(direction -> asked.put(direction, stops(direction))));
        List<Line> serving = new ArrayList<>();
        List<TargetCopy.Direction> directions = new ArrayList<>();
        List<Stop> stops = new ArrayList<>();
        List<CompletableFuture<List<Trip>>> timetables = new ArrayList<>();
        String name = null;
        for (Line line : lines) {
            List<Stop> ofLine = new ArrayList<>();
            boolean serves = false;
            for (TargetCopy.DirectionName direction : line.directions()) {
                List<Stop> ofDirection = deadline.wait(asked.get(direction));
                ofLine.addAll(ofDirection);
                Optional<Stop> found = ofDirection.stream().filter(stop -> stop.id().equals(id)).findFirst();
                if (found.isPresent()) {
                    name = found.get().name();
                    serves = true;
                    directions.add(new TargetCopy.Direction(direction.lineId(), direction.directionId()));
                    timetables.addAll(timetables(direction));
                }
            }
            if (serves) {
                serving.add(line);
                stops.addAll(ofLine);
            }
        }
        if (serving.isEmpty()) {
            return Optional.empty();
        }
        List<String> trips = deadline.waitAll(timetables).stream().filter(trip -> trip.callsAt(id)).map(Trip::id)
                .distinct().toList();
        return Optional.of(new TargetCopy(label(name), serving.stream().map(Line::id).toList(), List.of(id), trips,
                copy(serving, stops, directions, null)));
    }

    private Optional<TargetCopy> trip(List<Line> lines, String id, Deadline deadline) {
        List<CompletableFuture<List<Trip>>> timetables = lines.stream().flatMap(line -> line.directions().stream())
                .flatMap(direction -> timetables(direction).stream()).toList();
        Optional<Trip> found = deadline.waitAll(timetables).stream()
                .filter(trip -> trip.id().equals(id) && !trip.calls().isEmpty()).findFirst();
        return found.map(trip -> {
            Line line = lines.stream().filter(one -> one.id().equals(trip.direction().lineId())).findFirst()
                    .orElseThrow();
            Call first = trip.calls().getFirst();
            String label = first.time() + (first.dayOffset() > 0 ? " (next day)" : "") + " " + first.stop().name()
                    + " → " + trip.calls().getLast().stop().name() + ", " + DAY_NAMES.get(trip.dayType())
                    + " (" + line.name() + ")";
            return new TargetCopy(label(label), List.of(line.id()), ids(trip.calls().stream().map(Call::stop).toList()),
                    List.of(), copy(List.of(line), stopsOf(line, deadline), null, trip));
        });
    }

    private static TargetCopy.Copy copy(List<Line> lines, List<Stop> stops, List<TargetCopy.Direction> directions,
            Trip trip) {
        Map<String, String> names = new LinkedHashMap<>();
        stops.forEach(stop -> names.put(stop.id(), stop.name()));
        lines.forEach(line -> names.put(line.id(), line.name()));
        List<TargetCopy.DirectionName> directionNames = lines.stream()
                .flatMap(line -> line.directions().stream()).toList();
        if (trip == null) {
            return new TargetCopy.Copy(names, directionNames, directions, null, null, null, null);
        }
        trip.calls().forEach(call -> names.putIfAbsent(call.stop().id(), call.stop().name()));
        return new TargetCopy.Copy(names, directionNames, null, trip.direction().lineId(),
                trip.direction().directionId(), trip.dayType(), trip.calls().stream()
                        .map(call -> new TargetCopy.Call(call.stop().id(), call.time(), call.dayOffset())).toList());
    }

    private static List<String> ids(List<Stop> stops) {
        Set<String> ids = new LinkedHashSet<>();
        stops.forEach(stop -> ids.add(stop.id()));
        return List.copyOf(ids);
    }

    private static String label(String text) {
        return text.length() <= LABEL_LENGTH ? text : text.substring(0, LABEL_LENGTH);
    }

    private List<Stop> stopsOf(Line line, Deadline deadline) {
        return deadline.waitAll(line.directions().stream().map(this::stops).toList());
    }

    private CompletableFuture<List<Line>> lines() {
        return ask("/api/v2/lines", body -> list(body).map(line -> {
            String id = text(line, "lineId");
            return new Line(id, text(line, "designation"), list(line.get("directions"))
                    .map(direction -> new TargetCopy.DirectionName(id, text(direction, "directionId"),
                            text(direction, "originLabel") + " → " + text(direction, "destinationLabel")))
                    .toList());
        }).toList());
    }

    private CompletableFuture<List<Stop>> stops(TargetCopy.DirectionName direction) {
        return ask("/api/v2/lines/" + encode(direction.lineId()) + "/stops?directionId="
                        + encode(direction.directionId()),
                body -> list(body.get("stops")).map(CoreNetwork::stop).toList());
    }

    private List<CompletableFuture<List<Trip>>> timetables(TargetCopy.DirectionName direction) {
        return DAY_NAMES.keySet().stream().map(day -> ask("/api/v2/lines/" + encode(direction.lineId())
                        + "/timetables?directionId=" + encode(direction.directionId()) + "&serviceDayType=" + day,
                body -> list(body.get("trips")).map(trip -> new Trip(text(trip, "tripId"), direction, day,
                        list(trip.get("stops")).map(CoreNetwork::call).toList())).toList())).toList();
    }

    private static Stop stop(JsonNode node) {
        return new Stop(text(node, "stopId"), text(node, "name"));
    }

    private static Call call(JsonNode node) {
        String time = text(node, "scheduledTime");
        JsonNode offset = node.get("dayOffset");
        if (!TIME.matcher(time).matches() || offset == null || !offset.isInt() || offset.intValue() < 0) {
            throw new NetworkUnavailableException("core answered a scheduled time that is not one");
        }
        return new Call(stop(node), time, offset.intValue());
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        if (value == null || !value.isString() || value.asString().isBlank()) {
            throw new NetworkUnavailableException("core answered without " + field);
        }
        return value.asString();
    }

    private static Stream<JsonNode> list(JsonNode node) {
        if (node == null || !node.isArray()) {
            throw new NetworkUnavailableException("core answered without an expected list");
        }
        return node.valueStream();
    }

    /** The kept answer, or a new call that everyone who asks meanwhile shares. A failed one is forgotten. */
    @SuppressWarnings("unchecked")
    private <T> CompletableFuture<T> ask(String path, Function<JsonNode, T> read) {
        Instant now = clock.instant();
        CompletableFuture<T> mine = new CompletableFuture<>();
        Kept entry = kept.compute(path, (key, old) ->
                old != null && old.usable(now) ? old : new Kept(mine, now, now.plus(keep)));
        if (entry.answer() == mine) {
            call(path, read).whenComplete((value, failure) -> {
                if (failure == null) {
                    mine.complete(value);
                } else {
                    kept.remove(path, entry);
                    mine.completeExceptionally(failure);
                }
            });
        }
        return (CompletableFuture<T>) entry.answer();
    }

    private <T> CompletableFuture<T> call(String path, Function<JsonNode, T> read) {
        HttpRequest request = HttpRequest.newBuilder(URI.create(baseUrl + path)).timeout(timeout)
                .header("Accept", "application/json").build();
        return http.sendAsync(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8))
                .orTimeout(timeout.toMillis(), TimeUnit.MILLISECONDS)
                .thenApply(response -> {
                    if (response.statusCode() != 200) {
                        throw new NetworkUnavailableException("core answered " + response.statusCode());
                    }
                    return read.apply(json.readTree(response.body()));
                });
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20");
    }
}
