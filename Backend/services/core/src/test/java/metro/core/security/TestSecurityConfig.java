package metro.core.security;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;

/**
 * Imports core's real security setup into a {@code @WebMvcTest} slice, with the in-memory test key instead of
 * CORE_JWT_PRIVATE_KEY. Without it the slice would use Spring Boot's default security.
 */
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@Import({SecurityConfig.class, ErrorResponseWriter.class, TestSecurityConfig.Keys.class})
public @interface TestSecurityConfig {

    /** Signing keys for tests. */
    @TestConfiguration(proxyBeanMethods = false)
    class Keys {
        @Bean
        SigningKeys signingKeys() {
            return TestKeys.signingKeys();
        }
    }
}
