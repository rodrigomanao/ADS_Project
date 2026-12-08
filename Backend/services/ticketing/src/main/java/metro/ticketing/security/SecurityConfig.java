package metro.ticketing.security;

import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimNames;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;

/**
 * Stateless security of ticketing, as 005 contracts/access-token.md: bearer tokens signed by core (RS256),
 * verified locally with core's public key from {@code METRO_JWT_PUBLIC_KEY}, so ticketing keeps working while core
 * is down (TD-01). Access rules are declared on controller methods ({@code @PreAuthorize}).
 *
 * <p>Without a configured key the service still starts (passenger occupancy levels stay available) and every
 * token is refused, so staff operations answer 401.
 */
@Configuration(proxyBeanMethods = false)
@EnableMethodSecurity
public class SecurityConfig {

    public static final String ISSUER = "metro-core";
    public static final String AUDIENCE = "metro";
    public static final String PROFILE_CLAIM = "profile";

    private static final Logger LOG = LoggerFactory.getLogger(SecurityConfig.class);

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, JwtDecoder jwtDecoder, ErrorResponseWriter writer)
            throws Exception {
        AuthenticationEntryPoint unauthenticated =
                (request, response, exception) -> writer.write(request, response, ErrorCode.UNAUTHENTICATED);
        AccessDeniedHandler forbidden =
                (request, response, exception) -> writer.write(request, response, ErrorCode.FORBIDDEN);

        http
                .csrf(csrf -> csrf.disable())
                .httpBasic(basic -> basic.disable())
                .formLogin(form -> form.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(requests -> requests
                        .requestMatchers(HttpMethod.GET, "/health", "/api/v1/occupancy/levels",
                                "/api/v1/ticket-types").permitAll()
                        // Metrics (013): served only on the management port, which the gateway never routes.
                        .requestMatchers(HttpMethod.GET, "/actuator/prometheus").permitAll()
                        .requestMatchers("/error").permitAll()
                        .anyRequest().authenticated())
                .oauth2ResourceServer(resourceServer -> resourceServer
                        .jwt(jwt -> jwt.decoder(jwtDecoder).jwtAuthenticationConverter(profileConverter()))
                        .authenticationEntryPoint(unauthenticated)
                        .accessDeniedHandler(forbidden))
                .exceptionHandling(handling -> handling
                        .authenticationEntryPoint(unauthenticated)
                        .accessDeniedHandler(forbidden));
        return http.build();
    }

    @Bean
    JwtDecoder jwtDecoder(@Value("${metro.jwt.public-key:}") String publicKeyPem) {
        if (publicKeyPem == null || publicKeyPem.isBlank()) {
            LOG.warn("METRO_JWT_PUBLIC_KEY is not set: staff operations will refuse every token");
            return token -> {
                throw new BadJwtException("No public key configured");
            };
        }
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withPublicKey(PublicKeys.fromPem(publicKeyPem))
                .signatureAlgorithm(SignatureAlgorithm.RS256)
                .build();
        OAuth2TokenValidator<Jwt> audience = new JwtClaimValidator<List<String>>(
                JwtClaimNames.AUD, values -> values != null && values.contains(AUDIENCE));
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(ISSUER), audience));
        return decoder;
    }

    /** Maps the profile claim to ROLE_PASSENGER or ROLE_STAFF (Q-05). */
    public static JwtAuthenticationConverter profileConverter() {
        JwtGrantedAuthoritiesConverter authorities = new JwtGrantedAuthoritiesConverter();
        authorities.setAuthoritiesClaimName(PROFILE_CLAIM);
        authorities.setAuthorityPrefix("ROLE_");
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(authorities);
        return converter;
    }
}
