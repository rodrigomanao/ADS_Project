package metro.core.events;

import org.springframework.amqp.core.TopicExchange;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Broker objects of core (008 contracts/events.md, section 1): the shared {@code metro.events} topic exchange,
 * declared when core connects. Queues belong to the consumers.
 */
@Configuration(proxyBeanMethods = false)
@EnableScheduling
public class EventsConfig {

    public static final String EXCHANGE = "metro.events";
    /** Key of 004 contracts/disruption-created.md. */
    public static final String DISRUPTION_CREATED = "disruption.created.v1";
    /** Key of 003 contracts/schedule-changed.md. */
    public static final String SCHEDULE_CHANGED = "schedule.changed.v1";

    @Bean
    TopicExchange eventsExchange() {
        return new TopicExchange(EXCHANGE, true, false);
    }
}
