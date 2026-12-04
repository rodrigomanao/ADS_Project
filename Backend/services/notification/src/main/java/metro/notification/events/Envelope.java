package metro.notification.events;

import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** The envelope of 008 and its fields. What is missing or wrong is an {@link IllegalArgumentException}. */
record Envelope(UUID eventId, JsonNode data) {

    /** Reads version 1 of an event. */
    static Envelope read(JsonMapper json, byte[] body, String eventType) {
        JsonNode event = tree(json, body);
        if (!eventType.equals(text(event, "eventType")) || integer(event, "version") != 1) {
            throw new IllegalArgumentException("Not " + eventType + " version 1");
        }
        UUID eventId = uuid(event, "eventId");
        instant(event, "occurredAt");
        text(event, "producer");
        JsonNode data = event.get("data");
        if (data == null || !data.isObject()) {
            throw wrong("data");
        }
        return new Envelope(eventId, data);
    }

    /** The identifier of an event that may not be accepted, if it can be read. */
    static Optional<UUID> eventId(JsonMapper json, byte[] body) {
        try {
            return Optional.of(uuid(tree(json, body), "eventId"));
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    private static JsonNode tree(JsonMapper json, byte[] body) {
        try {
            return json.readTree(body);
        } catch (JacksonException e) {
            throw new IllegalArgumentException("Not JSON", e);
        }
    }

    static String text(JsonNode node, String field) {
        return text(field, node.get(field));
    }

    private static String text(String field, JsonNode value) {
        if (value == null || !value.isString() || value.asString().isBlank()) {
            throw wrong(field);
        }
        return value.asString();
    }

    static List<String> texts(JsonNode node, String field) {
        JsonNode values = node.get(field);
        if (values == null || !values.isArray() || values.isEmpty()) {
            throw wrong(field);
        }
        List<String> texts = new ArrayList<>();
        values.forEach(value -> texts.add(text(field, value)));
        return List.copyOf(texts);
    }

    static int integer(JsonNode node, String field) {
        JsonNode value = node.get(field);
        if (value == null || !value.isIntegralNumber() || !value.canConvertToInt()) {
            throw wrong(field);
        }
        return value.asInt();
    }

    static UUID uuid(JsonNode node, String field) {
        String text = text(node, field);
        UUID uuid = UUID.fromString(text);
        if (!uuid.toString().equalsIgnoreCase(text)) {
            throw wrong(field); // a short form, which Java completes
        }
        return uuid;
    }

    static Instant instant(JsonNode node, String field) {
        try {
            return Instant.parse(text(node, field));
        } catch (DateTimeParseException e) {
            throw wrong(field);
        }
    }

    static LocalDate date(JsonNode node, String field) {
        try {
            return LocalDate.parse(text(node, field));
        } catch (DateTimeParseException e) {
            throw wrong(field);
        }
    }

    static <E extends Enum<E>> E constant(Class<E> type, JsonNode node, String field) {
        return Enum.valueOf(type, text(node, field));
    }

    static IllegalArgumentException wrong(String field) {
        return new IllegalArgumentException(field + " is missing or wrong");
    }
}
