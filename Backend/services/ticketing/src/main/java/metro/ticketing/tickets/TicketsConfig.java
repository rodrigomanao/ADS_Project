package metro.ticketing.tickets;

import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** The clock of purchases and ticket states, replaced in tests. */
@Configuration(proxyBeanMethods = false)
public class TicketsConfig {

    @Bean
    Clock ticketsClock() {
        return Clock.systemUTC();
    }
}
