package metro.notification.events;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.UUID;
import java.util.function.Consumer;
import metro.notification.inbox.ScheduleChange;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/** 009 T045: what is accepted of ScheduleChanged (contracts/schedule-consumer.md; FR-014, FR-024). */
class ScheduleChangedTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    /** The example of the producer's contract, word for word. */
    private static final String EXAMPLE = """
            {
              "eventId": "5f0d3c52-1b64-4b8e-9a0f-0c8b6f1f2a77",
              "eventType": "ScheduleChanged",
              "version": 1,
              "occurredAt": "2026-12-04T15:00:00Z",
              "producer": "core",
              "data": {
                "timetableVersionId": "staff-line-1-outbound-weekday-2026-12-14",
                "lineId": "line-1",
                "directionId": "outbound",
                "serviceDayType": "WEEKDAY",
                "effectiveFrom": "2026-12-14",
                "createdAt": "2026-12-04T15:00:00Z"
              }
            }
            """;

    @Test
    void readsTheExampleOfTheContract() {
        assertThat(read(EXAMPLE)).isEqualTo(new ScheduleChanged(
                UUID.fromString("5f0d3c52-1b64-4b8e-9a0f-0c8b6f1f2a77"),
                new ScheduleChange("staff-line-1-outbound-weekday-2026-12-14", "line-1", "outbound", "WEEKDAY",
                        LocalDate.parse("2026-12-14"))));
    }

    @ParameterizedTest
    @ValueSource(strings = {"WEEKDAY", "SATURDAY", "SUNDAY_OR_HOLIDAY"})
    void readsEachKindOfDay(String dayType) {
        assertThat(read(data(data -> data.put("serviceDayType", dayType))).change().serviceDayType())
                .isEqualTo(dayType);
    }

    @Test
    void aDateAlreadyPastIsAccepted() {
        assertThat(read(data(data -> data.put("effectiveFrom", "2020-01-01"))).change().effectiveFrom())
                .isEqualTo(LocalDate.parse("2020-01-01"));
    }

    @Test
    void unknownFieldsAreIgnored() {
        ObjectNode event = data(data -> data.put("trips", 3));
        event.putObject("trace").put("id", "x");

        assertThat(read(event)).isEqualTo(read(EXAMPLE));
    }

    @ParameterizedTest
    @ValueSource(strings = {"timetableVersionId", "lineId", "directionId", "serviceDayType", "effectiveFrom",
        "createdAt"})
    void requiredFieldMissingOrWrong(String field) {
        assertRefused(data(data -> data.remove(field)));
        assertRefused(data(data -> data.putNull(field)));
        assertRefused(data(data -> data.put(field, "")));
        assertRefused(data(data -> data.put(field, " ")));
        assertRefused(data(data -> data.put(field, true)));
        assertRefused(data(data -> data.put(field, 7)));
        assertRefused(data(data -> data.putObject(field)));
        assertRefused(data(data -> data.putArray(field).add("x")));
    }

    @ParameterizedTest
    @CsvSource({"serviceDayType, SUNDAY", "serviceDayType, weekday", "effectiveFrom, 2026-02-30",
        "effectiveFrom, 14/12/2026", "effectiveFrom, 2026-12-14T00:00:00Z", "createdAt, 2026-12-04"})
    void textThatIsNotTheValue(String field, String value) {
        assertRefused(data(data -> data.put(field, value)));
    }

    /** Longer than the column: it could never be stored. */
    @ParameterizedTest
    @ValueSource(strings = {"timetableVersionId", "lineId", "directionId"})
    void identifierTooLong(String field) {
        assertThat(read(data(data -> data.put(field, "x".repeat(255))))).isNotNull();
        assertRefused(data(data -> data.put(field, "x".repeat(256))));
    }

    @ParameterizedTest
    @ValueSource(strings = {"eventId", "eventType", "version", "occurredAt", "producer", "data"})
    void envelopeFieldMissingOrWrong(String field) {
        assertRefused(event(event -> event.remove(field)));
        assertRefused(event(event -> event.putNull(field)));
        assertRefused(event(event -> event.put(field, true)));
        assertRefused(event(event -> event.put(field, "")));
    }

    @Test
    void anotherEventOrVersion() {
        assertRefused(event(event -> event.put("eventType", "DisruptionCreated")));
        assertRefused(event(event -> event.put("version", 2)));
        assertRefused(event(event -> event.put("version", "1")));
        assertRefused(event(event -> event.put("eventId", "1-1-1-1-1")));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "not json", "[]", "\"x\"", "null", "{}"})
    void notAnEvent(String body) {
        assertThatThrownBy(() -> read(body)).isInstanceOf(IllegalArgumentException.class);
    }

    private static ScheduleChanged read(String body) {
        return ScheduleChanged.read(JSON, body.getBytes(StandardCharsets.UTF_8));
    }

    private static ScheduleChanged read(ObjectNode event) {
        return read(event.toString());
    }

    private static void assertRefused(ObjectNode event) {
        assertThatThrownBy(() -> read(event)).as(event.toString()).isInstanceOf(IllegalArgumentException.class);
    }

    private static ObjectNode event(Consumer<ObjectNode> change) {
        ObjectNode event = (ObjectNode) JSON.readTree(EXAMPLE);
        change.accept(event);
        return event;
    }

    private static ObjectNode data(Consumer<ObjectNode> change) {
        return event(event -> change.accept((ObjectNode) event.get("data")));
    }
}
