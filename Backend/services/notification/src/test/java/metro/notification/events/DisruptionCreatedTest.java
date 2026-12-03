package metro.notification.events;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;
import metro.notification.inbox.Disruption;
import metro.notification.inbox.Disruption.Scope;
import metro.notification.subscriptions.ChangeType;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/** 009 T022: what is accepted of DisruptionCreated (contracts/disruption-consumer.md; FR-009, FR-014). */
class DisruptionCreatedTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final UUID EVENT = UUID.fromString("0f6a1c52-7d0b-4d0e-8a55-3f1d8a3c9b11");
    private static final UUID DISRUPTION = UUID.fromString("9b2f7c1e-54a3-4f0b-9a0e-6f2b1d7c8e40");
    private static final Instant START = Instant.parse("2026-12-03T10:00:00Z");
    private static final Instant END = Instant.parse("2026-12-03T12:00:00Z");

    /** The example of the producer's contract, word for word. */
    @Test
    void readsTheExampleOfTheContract() {
        DisruptionCreated event = read("""
                {
                  "eventId": "0f6a1c52-7d0b-4d0e-8a55-3f1d8a3c9b11",
                  "eventType": "DisruptionCreated",
                  "version": 1,
                  "occurredAt": "2026-12-03T09:40:00Z",
                  "producer": "core",
                  "data": {
                    "disruptionId": "9b2f7c1e-54a3-4f0b-9a0e-6f2b1d7c8e40",
                    "type": "DELAY",
                    "scope": "LINE",
                    "lineId": "line-1",
                    "periodStart": "2026-12-03T10:00:00Z",
                    "periodEnd": "2026-12-03T12:00:00Z",
                    "delayMinutes": 10,
                    "notice": "Road works.",
                    "createdAt": "2026-12-03T09:40:00Z"
                  }
                }
                """);

        assertThat(event).isEqualTo(new DisruptionCreated(EVENT, new Disruption(DISRUPTION, ChangeType.DELAY,
                Scope.LINE, "line-1", null, null, null, List.of(), START, END, 10, "Road works.")));
    }

    @ParameterizedTest
    @CsvSource({"DELAY, LINE", "DELAY, TRIP", "CANCELLATION, LINE", "CANCELLATION, TRIP", "DIVERSION, LINE",
        "DIVERSION, TRIP", "STOP, STOP"})
    void readsEachTypeAndScope(ChangeType type, Scope scope) {
        boolean trip = scope == Scope.TRIP;
        boolean stops = type == ChangeType.DIVERSION || type == ChangeType.STOP;

        assertThat(read(event(type.name(), scope.name())).disruption()).isEqualTo(new Disruption(DISRUPTION, type,
                scope, scope == Scope.STOP ? null : "line-1", trip ? "outbound" : null, trip ? "trip-1" : null,
                trip ? LocalDate.parse("2026-12-03") : null, stops ? List.of("stop-a", "stop-b") : List.of(), START,
                END, type == ChangeType.DELAY ? 10 : null, "Road works."));
    }

    @Test
    void noticeIsOptionalAndKeptAsWritten() {
        assertThat(read(event("DELAY", "LINE", data -> data.remove("notice"))).disruption().notice()).isNull();
        assertThat(read(event("DELAY", "LINE", data -> data.putNull("notice"))).disruption().notice()).isNull();
        String text = "  <b>Obras</b>\n\"Ação\" 🚍 ";
        assertThat(read(event("DELAY", "LINE", data -> data.put("notice", text))).disruption().notice())
                .isEqualTo(text);
    }

    @Test
    void unknownFieldsAreIgnored() {
        ObjectNode event = event("DELAY", "LINE", data -> data.put("severity", 3));
        event.putObject("trace").put("id", "x");

        assertThat(read(event)).isEqualTo(read(event("DELAY", "LINE")));
    }

    /** Fields that the type and scope do not have are not read, whatever they hold. */
    @Test
    void fieldsOfOtherTypesAreIgnored() {
        ObjectNode event = event("CANCELLATION", "LINE", data -> data.put("delayMinutes", "x").put("stopIds", 1)
                .put("serviceDate", "x").put("tripId", "trip-9"));

        assertThat(read(event)).isEqualTo(read(event("CANCELLATION", "LINE")));
    }

    static Stream<Arguments> required() {
        List<Arguments> required = new ArrayList<>();
        for (String[] kind : new String[][] {{"DELAY", "LINE"}, {"DELAY", "TRIP"}, {"CANCELLATION", "LINE"},
            {"CANCELLATION", "TRIP"}, {"DIVERSION", "LINE"}, {"DIVERSION", "TRIP"}, {"STOP", "STOP"}}) {
            List<String> fields = new ArrayList<>(List.of("disruptionId", "type", "scope", "periodStart", "periodEnd",
                    "createdAt"));
            if (!kind[1].equals("STOP")) {
                fields.add("lineId");
            }
            if (kind[1].equals("TRIP")) {
                fields.addAll(List.of("directionId", "tripId", "serviceDate"));
            }
            if (kind[0].equals("DIVERSION") || kind[0].equals("STOP")) {
                fields.add("stopIds");
            }
            if (kind[0].equals("DELAY")) {
                fields.add("delayMinutes");
            }
            fields.forEach(field -> required.add(Arguments.of(kind[0], kind[1], field)));
        }
        return required.stream();
    }

    @ParameterizedTest
    @MethodSource("required")
    void requiredFieldMissingOrWrong(String type, String scope, String field) {
        assertRefused(event(type, scope, data -> data.remove(field)));
        assertRefused(event(type, scope, data -> data.putNull(field)));
        assertRefused(event(type, scope, data -> data.put(field, "")));
        assertRefused(event(type, scope, data -> data.put(field, " ")));
        assertRefused(event(type, scope, data -> data.put(field, true)));
        assertRefused(event(type, scope, data -> data.put(field, 1.5)));
        assertRefused(event(type, scope, data -> data.putObject(field)));
        if (!field.equals("delayMinutes")) {
            assertRefused(event(type, scope, data -> data.put(field, 7)));
        }
    }

    @ParameterizedTest
    @CsvSource({
        "disruptionId, 1-1-1-1-1", "disruptionId, abc", "type, SCHEDULE", "type, delay", "scope, NETWORK",
        "scope, line", "periodStart, 2026-12-03T10:00:00", "periodStart, 2026-12-03", "periodEnd, tomorrow",
        "createdAt, 2026-13-03T10:00:00Z", "serviceDate, 2026-02-30", "serviceDate, 03/12/2026", "delayMinutes, 10"
    })
    void textThatIsNotTheValue(String field, String value) {
        assertRefused(event("DELAY", "TRIP", data -> data.put(field, value)));
    }

    @Test
    void delayIsAnInteger() {
        assertThat(read(event("DELAY", "LINE", data -> data.put("delayMinutes", 180))).disruption().delayMinutes())
                .isEqualTo(180);
        assertRefused(event("DELAY", "LINE", data -> data.put("delayMinutes", 1L << 40)));
        assertRefused(event("DELAY", "LINE", data -> data.put("delayMinutes", 10.0)));
    }

    @Test
    void stopsAreAtLeastOneText() {
        assertRefused(event("STOP", "STOP", data -> data.putArray("stopIds")));
        assertRefused(event("STOP", "STOP", data -> data.putArray("stopIds").add("stop-a").add(1)));
        assertRefused(event("STOP", "STOP", data -> data.putArray("stopIds").add("stop-a").addNull()));
        assertRefused(event("STOP", "STOP", data -> data.putArray("stopIds").add(" ")));
        assertRefused(event("STOP", "STOP", data -> data.put("stopIds", "stop-a")));
    }

    @ParameterizedTest
    @CsvSource({"DELAY, STOP", "CANCELLATION, STOP", "DIVERSION, STOP", "STOP, LINE", "STOP, TRIP"})
    void typeAndScopeThatDoNotGoTogether(String type, String scope) {
        assertRefused(event(type, scope));
    }

    @Test
    void endIsAfterTheStart() {
        assertRefused(event("DELAY", "LINE", data -> data.put("periodEnd", START.toString())));
        assertRefused(event("DELAY", "LINE", data -> data.put("periodEnd", START.minusSeconds(1).toString())));
        assertThat(read(event("DELAY", "LINE", data -> data.put("periodEnd", START.plusNanos(1000).toString()))))
                .isNotNull();
    }

    @ParameterizedTest
    @ValueSource(strings = {"eventId", "eventType", "version", "occurredAt", "producer", "data"})
    void envelopeFieldMissingOrWrong(String field) {
        ObjectNode missing = event("DELAY", "LINE");
        missing.remove(field);
        assertRefused(missing);
        assertRefused(event("DELAY", "LINE").putNull(field));
        assertRefused(event("DELAY", "LINE").put(field, "x y").put(field, ""));
        assertRefused(event("DELAY", "LINE").put(field, false));
        assertRefused(event("DELAY", "LINE").put(field, 2));
    }

    @Test
    void otherEventTypeOrVersion() {
        assertRefused(event("DELAY", "LINE").put("eventType", "DisruptionClosed"));
        assertRefused(event("DELAY", "LINE").put("eventType", "disruptioncreated"));
        assertRefused(event("DELAY", "LINE").put("version", 2));
        assertRefused(event("DELAY", "LINE").put("version", 0));
        assertRefused(event("DELAY", "LINE").put("version", "1"));
        assertRefused(event("DELAY", "LINE").put("eventId", "x"));
        assertRefused(event("DELAY", "LINE").put("occurredAt", "x"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", " ", "x", "null", "1", "\"text\"", "[]", "{}", "{\"eventId\":", "{\"data\":{}}"})
    void bodyThatIsNotAnEvent(String body) {
        assertThatThrownBy(() -> read(body)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void deeplyNestedBody() {
        String body = "{\"data\":" + "[".repeat(100_000);
        assertThatThrownBy(() -> read(body)).isInstanceOf(IllegalArgumentException.class);
    }

    private static void assertRefused(JsonNode event) {
        assertThatThrownBy(() -> read(event)).as(event.toString()).isInstanceOf(IllegalArgumentException.class);
    }

    private static DisruptionCreated read(JsonNode event) {
        return read(event.toString());
    }

    private static DisruptionCreated read(String body) {
        return DisruptionCreated.read(JSON, body.getBytes(StandardCharsets.UTF_8));
    }

    private interface Change {
        void apply(ObjectNode data);
    }

    private static ObjectNode event(String type, String scope) {
        return event(type, scope, data -> { });
    }

    /** What core publishes for the type and scope, with the data changed. */
    private static ObjectNode event(String type, String scope, Change change) {
        ObjectNode event = JSON.createObjectNode().put("eventId", EVENT.toString()).put("eventType",
                "DisruptionCreated").put("version", 1).put("occurredAt", "2026-12-03T09:40:00Z").put("producer",
                "core");
        ObjectNode data = event.putObject("data").put("disruptionId", DISRUPTION.toString()).put("type", type)
                .put("scope", scope).put("periodStart", START.toString()).put("periodEnd", END.toString())
                .put("notice", "Road works.").put("createdAt", "2026-12-03T09:40:00Z");
        if (!scope.equals("STOP")) {
            data.put("lineId", "line-1");
        }
        if (scope.equals("TRIP")) {
            data.put("directionId", "outbound").put("tripId", "trip-1").put("serviceDate", "2026-12-03");
        }
        if (type.equals("DIVERSION") || type.equals("STOP")) {
            data.putArray("stopIds").add("stop-a").add("stop-b");
        }
        if (type.equals("DELAY")) {
            data.put("delayMinutes", 10);
        }
        change.apply(data);
        return event;
    }
}
