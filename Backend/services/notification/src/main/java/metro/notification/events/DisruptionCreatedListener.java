package metro.notification.events;

import java.util.UUID;
import metro.notification.inbox.Processing;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.AmqpRejectAndDontRequeueException;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * Consumes {@code DisruptionCreated} (contracts/disruption-consumer.md). The message is acknowledged when this method
 * returns, that is after the commit. A failure of the database that may pass is tried again (EventsConfig); any other,
 * and a message that is not accepted, goes to the dead letters at once (FR-014; P-08).
 */
@Component
class DisruptionCreatedListener {

    private static final Logger LOG = LoggerFactory.getLogger(DisruptionCreatedListener.class);

    private final JsonMapper json;
    private final Processing processing;

    DisruptionCreatedListener(JsonMapper json, Processing processing) {
        this.json = json;
        this.processing = processing;
    }

    @RabbitListener(queues = EventsConfig.QUEUE)
    void onMessage(Message message) {
        String id = name(message);
        try {
            DisruptionCreated event = DisruptionCreated.read(json, message.getBody());
            boolean first = processing.process(event.eventId(), event.disruption());
            LOG.info("Event {}: disruption {} {}", id, event.disruption().id(),
                    first ? "processed" : "was already processed");
        } catch (RuntimeException failure) {
            if (EventsConfig.temporary(failure)) {
                LOG.warn("Event {} waits for the database: {}", id, failure.toString());
                throw failure;
            }
            LOG.error("Event {} goes to {}", id, EventsConfig.DEAD_LETTERS, failure);
            throw new AmqpRejectAndDontRequeueException("Event " + id + " cannot be processed", failure);
        }
    }

    /** How the event is named in the log: its identifier, or that of the message when it cannot be read. */
    private String name(Message message) {
        return DisruptionCreated.eventId(json, message.getBody()).map(UUID::toString)
                .orElseGet(() -> "of message " + message.getMessageProperties().getMessageId());
    }
}
