package metro.core.disruptions;

import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** The clock of disruptions, replaced in tests. */
@Configuration(proxyBeanMethods = false)
public class DisruptionsConfig {

    @Bean
    Clock disruptionsClock() {
        return Clock.systemUTC();
    }
}
