package metro.notification;

import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** The clock of the service, replaced in tests. */
@Configuration(proxyBeanMethods = false)
public class NotificationConfig {

    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }
}
