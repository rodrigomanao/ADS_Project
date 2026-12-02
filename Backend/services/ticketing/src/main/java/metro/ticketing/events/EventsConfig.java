package metro.ticketing.events;

import org.springframework.amqp.AmqpRejectAndDontRequeueException;
import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.boot.rabbitmq.autoconfigure.RabbitListenerRetrySettingsCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Broker objects of ticketing (008 contracts/events.md, section 1): the shared {@code metro.events} topic exchange
 * and the queues ticketing consumes, each with its dead-letter queue. Declaring them is idempotent; RabbitAdmin
 * declares them when ticketing connects.
 */
@Configuration(proxyBeanMethods = false)
@EnableScheduling
public class EventsConfig {

    public static final String EXCHANGE = "metro.events";
    public static final String TICKET_VALIDATED = "ticket.validated.v1";
    public static final String OCCUPANCY_CHANGED = "occupancy.changed.v1";
    public static final String TICKET_PURCHASED = "ticket.purchased.v1";
    public static final String OCCUPANCY_QUEUE = "occupancy.ticket-validated";
    public static final String OCCUPANCY_DLQ = OCCUPANCY_QUEUE + ".dlq";

    /**
     * Retries only failures that may pass on a later attempt; a listener that rejects a message
     * ({@link AmqpRejectAndDontRequeueException}, for example a malformed one) sends it to the dead-letter queue
     * without retrying.
     */
    @Bean
    RabbitListenerRetrySettingsCustomizer retryOnlyTransientFailures() {
        return settings -> settings.setExceptionPredicate(EventsConfig::retryable);
    }

    static boolean retryable(Throwable failure) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof AmqpRejectAndDontRequeueException) {
                return false;
            }
        }
        return true;
    }

    @Bean
    TopicExchange eventsExchange() {
        return new TopicExchange(EXCHANGE, true, false);
    }

    @Bean
    Queue occupancyQueue() {
        return QueueBuilder.durable(OCCUPANCY_QUEUE)
                .deadLetterExchange("")
                .deadLetterRoutingKey(OCCUPANCY_DLQ)
                .build();
    }

    @Bean
    Queue occupancyDeadLetterQueue() {
        return QueueBuilder.durable(OCCUPANCY_DLQ).build();
    }

    @Bean
    Binding occupancyBinding(Queue occupancyQueue, TopicExchange eventsExchange) {
        return BindingBuilder.bind(occupancyQueue).to(eventsExchange).with(TICKET_VALIDATED);
    }
}
