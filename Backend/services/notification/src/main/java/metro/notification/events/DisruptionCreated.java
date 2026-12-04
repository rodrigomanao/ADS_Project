package metro.notification.events;

import java.util.List;
import java.util.UUID;
import metro.notification.inbox.Disruption;
import metro.notification.inbox.Disruption.Scope;
import metro.notification.subscriptions.ChangeType;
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
        Envelope event = Envelope.read(json, body, EVENT_TYPE);
        return new DisruptionCreated(event.eventId(), disruption(event.data()));
    }

    private static Disruption disruption(JsonNode data) {
        ChangeType type = Envelope.constant(ChangeType.class, data, "type");
        Scope scope = Envelope.constant(Scope.class, data, "scope");
        if ((type == ChangeType.STOP) != (scope == Scope.STOP)) {
            throw new IllegalArgumentException("type and scope do not go together");
        }
        if (type == ChangeType.SCHEDULE) {
            throw Envelope.wrong("type"); // a preference, not a type of disruption (P-11)
        }
        boolean trip = scope == Scope.TRIP;
        boolean stops = type == ChangeType.DIVERSION || type == ChangeType.STOP;
        Envelope.instant(data, "createdAt");
        Disruption disruption = new Disruption(Envelope.uuid(data, "disruptionId"), type, scope,
                scope == Scope.STOP ? null : Envelope.text(data, "lineId"),
                trip ? Envelope.text(data, "directionId") : null,
                trip ? Envelope.text(data, "tripId") : null,
                trip ? Envelope.date(data, "serviceDate") : null,
                stops ? Envelope.texts(data, "stopIds") : List.of(),
                Envelope.instant(data, "periodStart"),
                Envelope.instant(data, "periodEnd"),
                type == ChangeType.DELAY ? Envelope.integer(data, "delayMinutes") : null,
                notice(data));
        if (!disruption.periodEnd().isAfter(disruption.periodStart())) {
            throw new IllegalArgumentException("periodEnd is not after periodStart");
        }
        return disruption;
    }

    private static String notice(JsonNode data) {
        JsonNode value = data.get("notice");
        if (value == null || value.isNull()) {
            return null;
        }
        if (!value.isString()) {
            throw Envelope.wrong("notice");
        }
        return value.asString();
    }
}
