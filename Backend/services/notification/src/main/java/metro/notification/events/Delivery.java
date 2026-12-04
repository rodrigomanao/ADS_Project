package metro.notification.events;

import java.util.UUID;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.AmqpRejectAndDontRequeueException;
import org.springframework.amqp.core.Message;
import tools.jackson.databind.json.JsonMapper;

/**
 * What every queue does with a message. A failure of the database that may pass is tried again (EventsConfig); any
 * other, and a message that is not accepted, goes to the dead letters at once (FR-014; P-08).
 */
final class Delivery {

    private static final Logger LOG = LoggerFactory.getLogger(Delivery.class);

    private Delivery() {
    }

    /** Runs the work, which tells what it did. */
    static void handle(JsonMapper json, Message message, String deadLetters, Supplier<String> work) {
        String id = name(json, message);
        try {
            LOG.info("Event {}: {}", id, work.get());
        } catch (RuntimeException failure) {
            if (EventsConfig.temporary(failure)) {
                LOG.warn("Event {} waits for the database: {}", id, failure.toString());
                throw failure;
            }
            LOG.error("Event {} goes to {}", id, deadLetters, failure);
            throw new AmqpRejectAndDontRequeueException("Event " + id + " cannot be processed", failure);
        }
    }

    /** How the event is named in the log: its identifier, or that of the message when it cannot be read. */
    private static String name(JsonMapper json, Message message) {
        return Envelope.eventId(json, message.getBody()).map(UUID::toString)
                .orElseGet(() -> "of message " + message.getMessageProperties().getMessageId());
    }
}
