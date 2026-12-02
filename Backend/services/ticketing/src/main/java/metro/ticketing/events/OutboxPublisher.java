package metro.ticketing.events;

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
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Publishes the outbox (research R-03): every second, the unpublished events in the order they were written, each
 * confirmed by RabbitMQ before it is marked published. When the broker is down the events stay and go out on a
 * later run, so an event is never lost and may be published twice (at least once, contracts/events.md §3).
 */
@Component
public class OutboxPublisher {

    private static final Logger LOG = LoggerFactory.getLogger(OutboxPublisher.class);
    private static final int BATCH = 100;
    private static final Duration CONFIRM_TIMEOUT = Duration.ofSeconds(5);

    private final OutboxRepository outbox;
    private final RabbitTemplate rabbit;
    private final Clock clock;

    @Autowired
    public OutboxPublisher(OutboxRepository outbox, RabbitTemplate rabbit) {
        this(outbox, rabbit, Clock.systemUTC());
    }

    OutboxPublisher(OutboxRepository outbox, RabbitTemplate rabbit, Clock clock) {
        this.outbox = outbox;
        this.rabbit = rabbit;
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "${metro.outbox.interval:1000}")
    public void publishPending() {
        for (OutboxRepository.Pending event : outbox.unpublished(BATCH)) {
            try {
                rabbit.invoke(operations -> {
                    operations.send(EventsConfig.EXCHANGE, event.routingKey(), message(event));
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

    private static Message message(OutboxRepository.Pending event) {
        MessageProperties properties = new MessageProperties();
        properties.setContentType(MessageProperties.CONTENT_TYPE_JSON);
        properties.setContentEncoding(StandardCharsets.UTF_8.name());
        properties.setDeliveryMode(MessageDeliveryMode.PERSISTENT);
        properties.setMessageId(event.eventId().toString());
        properties.setType(event.eventType());
        return new Message(event.payload().getBytes(StandardCharsets.UTF_8), properties);
    }
}
