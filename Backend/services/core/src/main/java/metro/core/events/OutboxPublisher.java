package metro.core.events;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.AmqpException;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageDeliveryMode;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * Publishes the outbox, outside any request (P-08): the unpublished events in the order they were recorded, each
 * confirmed by RabbitMQ before it is marked. While the broker does not answer they stay, so an event is never lost
 * and may be published twice (at least once, 008 contracts/events.md, section 3).
 */
@Component
@ConditionalOnProperty(name = "metro.outbox.enabled", matchIfMissing = true)
public class OutboxPublisher {

    private static final Logger LOG = LoggerFactory.getLogger(OutboxPublisher.class);
    private static final int BATCH = 100;
    private static final Duration CONFIRM_TIMEOUT = Duration.ofSeconds(5);

    private final OutboxRepository outbox;
    private final RabbitTemplate rabbit;
    private final JsonMapper json;
    private final Clock clock;

    @Autowired
    OutboxPublisher(OutboxRepository outbox, RabbitTemplate rabbit, JsonMapper json) {
        this(outbox, rabbit, json, Clock.systemUTC());
    }

    /** With the clock of a test. */
    public OutboxPublisher(OutboxRepository outbox, RabbitTemplate rabbit, JsonMapper json, Clock clock) {
        this.outbox = outbox;
        this.rabbit = rabbit;
        this.json = json;
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "${metro.outbox.interval:1000}")
    public void publishPending() {
        for (OutboxRepository.Pending event : outbox.unpublished(BATCH)) {
            Message message = message(event);
            try {
                rabbit.invoke(operations -> {
                    operations.send(EventsConfig.EXCHANGE, event.routingKey(), message);
                    operations.waitForConfirmsOrDie(CONFIRM_TIMEOUT.toMillis());
                    return null;
                });
            } catch (AmqpException e) {
                LOG.warn("Event {} not published yet; retrying on the next run ({})", event.eventId(),
                        e.getClass().getSimpleName());
                return;
            }
            outbox.markPublished(event.eventId(), clock.instant());
        }
    }

    private Message message(OutboxRepository.Pending event) {
        MessageProperties properties = new MessageProperties();
        properties.setContentType(MessageProperties.CONTENT_TYPE_JSON);
        properties.setContentEncoding(StandardCharsets.UTF_8.name());
        properties.setDeliveryMode(MessageDeliveryMode.PERSISTENT);
        properties.setMessageId(event.eventId().toString());
        properties.setType(json.readTree(event.payload()).get("eventType").asString());
        return new Message(event.payload().getBytes(StandardCharsets.UTF_8), properties);
    }
}
