package metro.notification.events;

import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import metro.notification.inbox.Disruption;
import metro.notification.inbox.Disruption.Scope;
import metro.notification.subscriptions.ChangeType;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The event {@code DisruptionCreated}, version 1 (disruption-created.md of 004; contracts/disruption-consumer.md), in
 * the envelope of 008. Unknown fields, and those that the type and scope do not have, are ignored.
 */
public record DisruptionCreated(UUID eventId, Disruption disruption) {

    private static final String EVENT_TYPE = "DisruptionCreated";

    /**
     * Reads a message.
     *
     * @throws IllegalArgumentException when it is not accepted
     */
    static DisruptionCreated read(JsonMapper json, byte[] body) {
        JsonNode event = tree(json, body);
        if (!EVENT_TYPE.equals(text(event, "eventType")) || integer(event, "version") != 1) {
            throw new IllegalArgumentException("Not " + EVENT_TYPE + " version 1");
        }
        UUID eventId = uuid(event, "eventId");
        instant(event, "occurredAt");
        text(event, "producer");
        JsonNode data = event.get("data");
        if (data == null || !data.isObject()) {
            throw new IllegalArgumentException("data is missing or wrong");
        }
        return new DisruptionCreated(eventId, disruption(data));
    }

    /** The identifier of an event that may not be accepted, if it can be read. */
    static Optional<UUID> eventId(JsonMapper json, byte[] body) {
        try {
            return Optional.of(uuid(tree(json, body), "eventId"));
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    private static Disruption disruption(JsonNode data) {
        ChangeType type = constant(ChangeType.class, data, "type");
        Scope scope = constant(Scope.class, data, "scope");
        if ((type == ChangeType.STOP) != (scope == Scope.STOP)) {
            throw new IllegalArgumentException("type and scope do not go together");
        }
        boolean trip = scope == Scope.TRIP;
        boolean stops = type == ChangeType.DIVERSION || type == ChangeType.STOP;
        instant(data, "createdAt");
        Disruption disruption = new Disruption(uuid(data, "disruptionId"), type, scope,
                scope == Scope.STOP ? null : text(data, "lineId"),
                trip ? text(data, "directionId") : null,
                trip ? text(data, "tripId") : null,
                trip ? date(data, "serviceDate") : null,
                stops ? texts(data, "stopIds") : List.of(),
                instant(data, "periodStart"),
                instant(data, "periodEnd"),
                type == ChangeType.DELAY ? integer(data, "delayMinutes") : null,
                notice(data));
        if (!disruption.periodEnd().isAfter(disruption.periodStart())) {
            throw new IllegalArgumentException("periodEnd is not after periodStart");
        }
        return disruption;
    }

    private static JsonNode tree(JsonMapper json, byte[] body) {
        try {
            return json.readTree(body);
        } catch (JacksonException e) {
            throw new IllegalArgumentException("Not JSON", e);
        }
    }

    private static String notice(JsonNode data) {
        JsonNode value = data.get("notice");
        if (value == null || value.isNull()) {
            return null;
        }
        if (!value.isString()) {
            throw wrong("notice");
        }
        return value.asString();
    }

    private static String text(JsonNode node, String field) {
        return text(field, node.get(field));
    }

    private static String text(String field, JsonNode value) {
        if (value == null || !value.isString() || value.asString().isBlank()) {
            throw wrong(field);
        }
        return value.asString();
    }

    private static List<String> texts(JsonNode node, String field) {
        JsonNode values = node.get(field);
        if (values == null || !values.isArray() || values.isEmpty()) {
            throw wrong(field);
        }
        List<String> texts = new ArrayList<>();
        values.forEach(value -> texts.add(text(field, value)));
        return List.copyOf(texts);
    }

    private static int integer(JsonNode node, String field) {
        JsonNode value = node.get(field);
        if (value == null || !value.isIntegralNumber() || !value.canConvertToInt()) {
            throw wrong(field);
        }
        return value.asInt();
    }

    private static UUID uuid(JsonNode node, String field) {
        String text = text(node, field);
        UUID uuid = UUID.fromString(text);
        if (!uuid.toString().equalsIgnoreCase(text)) {
            throw wrong(field); // a short form, which Java completes
        }
        return uuid;
    }

    private static Instant instant(JsonNode node, String field) {
        try {
            return Instant.parse(text(node, field));
        } catch (DateTimeParseException e) {
            throw wrong(field);
        }
    }

    private static LocalDate date(JsonNode node, String field) {
        try {
            return LocalDate.parse(text(node, field));
        } catch (DateTimeParseException e) {
            throw wrong(field);
        }
    }

    private static <E extends Enum<E>> E constant(Class<E> type, JsonNode node, String field) {
        return Enum.valueOf(type, text(node, field));
    }

    private static IllegalArgumentException wrong(String field) {
        return new IllegalArgumentException(field + " is missing or wrong");
    }
}
