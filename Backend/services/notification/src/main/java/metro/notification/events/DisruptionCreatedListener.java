package metro.notification.events;

import metro.notification.inbox.Processing;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * Consumes {@code DisruptionCreated} (contracts/disruption-consumer.md). The message is acknowledged when this method
 * returns, that is after the commit.
 */
@Component
class DisruptionCreatedListener {

    private final JsonMapper json;
    private final Processing processing;

    DisruptionCreatedListener(JsonMapper json, Processing processing) {
        this.json = json;
        this.processing = processing;
    }

    @RabbitListener(queues = EventsConfig.QUEUE)
    void onMessage(Message message) {
        Delivery.handle(json, message, EventsConfig.DEAD_LETTERS, () -> {
            DisruptionCreated event = DisruptionCreated.read(json, message.getBody());
            boolean first = processing.process(event.eventId(), event.disruption());
            return "disruption " + event.disruption().id() + (first ? " processed" : " was already processed");
        });
    }
}
