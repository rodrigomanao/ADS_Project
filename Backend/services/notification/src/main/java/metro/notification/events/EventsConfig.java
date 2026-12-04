package metro.notification.events;

import java.sql.SQLException;
import java.time.Duration;
import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.boot.rabbitmq.autoconfigure.RabbitListenerRetrySettingsCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.RecoverableDataAccessException;
import org.springframework.dao.TransientDataAccessException;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.transaction.TransactionSystemException;

/**
 * Broker objects of this service (contracts/disruption-consumer.md and schedule-consumer.md): its queues on the shared
 * {@code metro.events} exchange and their dead letters, declared when it connects, whether or not anybody subscribed.
 */
@Configuration(proxyBeanMethods = false)
public class EventsConfig {

    static final String EXCHANGE = "metro.events";
    static final String DISRUPTION_CREATED = "disruption.created.v1";
    static final String QUEUE = "notification.disruption-created";
    static final String DEAD_LETTERS = QUEUE + ".dlq";
    static final String SCHEDULE_CHANGED = "schedule.changed.v1";
    static final String SCHEDULE_QUEUE = "notification.schedule-changed";
    static final String SCHEDULE_DEAD_LETTERS = SCHEDULE_QUEUE + ".dlq";

    /** Failures of the database are tried again without limit; the message stays unacknowledged (P-08). */
    @Bean
    RabbitListenerRetrySettingsCustomizer retryDatabaseFailures() {
        return settings -> {
            settings.setMaxRetries(Long.MAX_VALUE);
            settings.setDelay(Duration.ofSeconds(1));
            settings.setMultiplier(2.0);
            settings.setMaxDelay(Duration.ofSeconds(30));
            settings.setExceptionPredicate(EventsConfig::temporary);
        };
    }

    /** Whether the failure is of the database and may pass. */
    static boolean temporary(Throwable failure) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof TransientDataAccessException || cause instanceof RecoverableDataAccessException
                    || cause instanceof DataAccessResourceFailureException) {
                return true;
            }
            if ((cause instanceof CannotCreateTransactionException || cause instanceof TransactionSystemException)
                    && causedBySql(cause)) {
                return true;
            }
        }
        return false;
    }

    private static boolean causedBySql(Throwable failure) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException) {
                return true;
            }
        }
        return false;
    }

    @Bean
    TopicExchange eventsExchange() {
        return new TopicExchange(EXCHANGE, true, false);
    }

    @Bean
    Queue disruptionQueue() {
        return QueueBuilder.durable(QUEUE).deadLetterExchange("").deadLetterRoutingKey(DEAD_LETTERS).build();
    }

    @Bean
    Queue disruptionDeadLetters() {
        return QueueBuilder.durable(DEAD_LETTERS).build();
    }

    @Bean
    Binding disruptionBinding(Queue disruptionQueue, TopicExchange eventsExchange) {
        return BindingBuilder.bind(disruptionQueue).to(eventsExchange).with(DISRUPTION_CREATED);
    }

    @Bean
    Queue scheduleQueue() {
        return QueueBuilder.durable(SCHEDULE_QUEUE).deadLetterExchange("").deadLetterRoutingKey(SCHEDULE_DEAD_LETTERS)
                .build();
    }

    @Bean
    Queue scheduleDeadLetters() {
        return QueueBuilder.durable(SCHEDULE_DEAD_LETTERS).build();
    }

    @Bean
    Binding scheduleBinding(Queue scheduleQueue, TopicExchange eventsExchange) {
        return BindingBuilder.bind(scheduleQueue).to(eventsExchange).with(SCHEDULE_CHANGED);
    }
}
