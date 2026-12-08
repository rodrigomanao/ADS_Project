package metro.core.security;

import java.security.interfaces.RSAPublicKey;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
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
 * Stateless security of core (feature 005, plan P-05): every protected request carries an RS256 bearer token,
 * verified locally with the public key, as described in contracts/access-token.md. The other services verify
 * tokens the same way with the key from {@code METRO_JWT_PUBLIC_KEY}.
 *
 * <p>The access rule of each operation (contracts/access-token.md, section 3) is declared on the controller method:
 * {@code @PreAuthorize("hasRole('PASSENGER')")} for {@code passenger}, {@code hasRole('STAFF')} for {@code staff};
 * {@code signed-in} operations only need a valid token, which the filter chain already requires.
 */
@Configuration(proxyBeanMethods = false)
@EnableMethodSecurity
public class SecurityConfig {

    /** Token issuer and audience, see contracts/access-token.md, section 1. */
    public static final String ISSUER = "metro-core";
    public static final String AUDIENCE = "metro";
    /** Claim holding PASSENGER or STAFF (Q-05). */
    public static final String PROFILE_CLAIM = "profile";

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
                        .requestMatchers(HttpMethod.POST, "/api/v1/accounts", "/api/v1/auth/login").permitAll()
                        .requestMatchers(HttpMethod.GET, "/.well-known/jwks.json", "/health").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/lines", "/api/v1/lines/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v2/lines", "/api/v2/lines/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/disruptions/effects").permitAll()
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

    /** Verifies signature (RS256 only), issuer, audience and expiry with the default 60 s clock skew. */
    @Bean
    JwtDecoder jwtDecoder(SigningKeys keys) {
        return jwtDecoderFor(keys.publicKey());
    }

    /**
     * The token decoder every service builds from the public key alone, without calling core (TD-01, FR-008).
     * ticketing and notification use the key from {@code METRO_JWT_PUBLIC_KEY}.
     */
    public static JwtDecoder jwtDecoderFor(RSAPublicKey publicKey) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withPublicKey(publicKey)
                .signatureAlgorithm(SignatureAlgorithm.RS256)
                .build();
        OAuth2TokenValidator<Jwt> audience = new JwtClaimValidator<List<String>>(
                JwtClaimNames.AUD, values -> values != null && values.contains(AUDIENCE));
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(ISSUER), audience));
        return decoder;
    }

    /** Maps the profile claim to ROLE_PASSENGER or ROLE_STAFF. */
    public static JwtAuthenticationConverter profileConverter() {
        JwtGrantedAuthoritiesConverter authorities = new JwtGrantedAuthoritiesConverter();
        authorities.setAuthoritiesClaimName(PROFILE_CLAIM);
        authorities.setAuthorityPrefix("ROLE_");
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(authorities);
        return converter;
    }
}
