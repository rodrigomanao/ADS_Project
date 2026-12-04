package metro.notification.network;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/** A local HTTP server in place of core: two lines, one of them with a short trip and a trip after midnight. */
final class FakeCore implements AutoCloseable {

    static final String LINES = """
            [{"lineId":"l1","designation":"República – Serpins","directions":[
               {"directionId":"out","originLabel":"República","destinationLabel":"Serpins"},
               {"directionId":"ret","originLabel":"Serpins","destinationLabel":"República"}]},
             {"lineId":"l2","designation":"Coimbra-B – Mercado","directions":[
               {"directionId":"out","originLabel":"Coimbra-B","destinationLabel":"Mercado"}]}]""";

    private final HttpServer server;
    private final Map<String, String> bodies = new ConcurrentHashMap<>();
    private final List<String> asked = new CopyOnWriteArrayList<>();
    private final AtomicInteger running = new AtomicInteger();
    private final AtomicInteger most = new AtomicInteger();
    private volatile long delayMillis;
    private volatile int status = 200;

    FakeCore() throws IOException {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), 0), 100);
        server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        body("/api/v2/lines", LINES);
        body("/api/v2/lines/l1/stops?directionId=out",
                stops("l1", "out", "re", "República", "me", "Mercado", "se", "Serpins"));
        body("/api/v2/lines/l1/stops?directionId=ret",
                stops("l1", "ret", "se", "Serpins", "x1", "Only back", "re", "República"));
        body("/api/v2/lines/l2/stops?directionId=out", stops("l2", "out", "cb", "Coimbra-B", "me", "Mercado"));
        for (String day : List.of("WEEKDAY", "SATURDAY", "SUNDAY_OR_HOLIDAY")) {
            timetable("l1", "out", day, "");
            timetable("l1", "ret", day, "");
            timetable("l2", "out", day, "");
        }
        timetable("l1", "out", "WEEKDAY", """
                {"tripId":"full","stops":[{"stopId":"re","name":"República","scheduledTime":"08:00","dayOffset":0},
                  {"stopId":"me","name":"Mercado","scheduledTime":"08:10","dayOffset":0},
                  {"stopId":"se","name":"Serpins","scheduledTime":"08:50","dayOffset":0}]},
                {"tripId":"short","stops":[{"stopId":"re","name":"República","scheduledTime":"09:00","dayOffset":0},
                  {"stopId":"me","name":"Mercado","scheduledTime":"09:10","dayOffset":0}]}""");
        timetable("l1", "ret", "SATURDAY", """
                {"tripId":"night","stops":[{"stopId":"se","name":"Serpins","scheduledTime":"23:50","dayOffset":0},
                  {"stopId":"re","name":"República","scheduledTime":"00:20","dayOffset":1}]}""");
        timetable("l2", "out", "SUNDAY_OR_HOLIDAY", """
                {"tripId":"late","stops":[{"stopId":"cb","name":"Coimbra-B","scheduledTime":"00:15","dayOffset":1},
                  {"stopId":"me","name":"Mercado","scheduledTime":"00:25","dayOffset":1}]}""");
        server.createContext("/", exchange -> {
            String path = exchange.getRequestURI().toString();
            asked.add(path);
            most.accumulateAndGet(running.incrementAndGet(), Math::max);
            try {
                if (delayMillis > 0) {
                    Thread.sleep(delayMillis);
                }
                String body = bodies.get(path);
                byte[] bytes = (body == null ? "{}" : body).getBytes(StandardCharsets.UTF_8);
                running.decrementAndGet();
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(body == null ? 404 : status, bytes.length);
                exchange.getResponseBody().write(bytes);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } finally {
                exchange.close();
            }
        });
        server.start();
    }

    String url() {
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    void body(String path, String body) {
        bodies.put(path, body);
    }

    void timetable(String line, String direction, String day, String trips) {
        body("/api/v2/lines/" + line + "/timetables?directionId=" + direction + "&serviceDayType=" + day,
                "{\"lineId\":\"" + line + "\",\"directionId\":\"" + direction + "\",\"serviceDayType\":\"" + day
                        + "\",\"trips\":[" + trips + "]}");
    }

    void remove(String path) {
        bodies.remove(path);
    }

    void delay(long millis) {
        delayMillis = millis;
    }

    void status(int code) {
        status = code;
    }

    List<String> asked() {
        return asked;
    }

    int mostAtOnce() {
        return most.get();
    }

    @Override
    public void close() {
        server.stop(0);
    }

    private static String stops(String line, String direction, String... idsAndNames) {
        StringBuilder list = new StringBuilder();
        for (int i = 0; i < idsAndNames.length; i += 2) {
            list.append(i == 0 ? "" : ",").append("{\"stopId\":\"").append(idsAndNames[i]).append("\",\"name\":\"")
                    .append(idsAndNames[i + 1]).append("\"}");
        }
        return "{\"lineId\":\"" + line + "\",\"directionId\":\"" + direction + "\",\"stops\":[" + list + "]}";
    }
}
