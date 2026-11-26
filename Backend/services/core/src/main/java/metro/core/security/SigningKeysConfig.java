package metro.core.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Loads the token signing keys at startup; core does not start without them (plan P-03). */
@Configuration(proxyBeanMethods = false)
public class SigningKeysConfig {

    @Bean
    SigningKeys signingKeys(@Value("${metro.jwt.private-key:}") String privateKeyPem) {
        return SigningKeys.fromPem(privateKeyPem);
    }
}
