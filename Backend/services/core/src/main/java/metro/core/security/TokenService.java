package metro.core.security;

import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import metro.core.account.Account;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.stereotype.Service;

/** Issues the RS256 access token of contracts/access-token.md, section 1 (P-01; C-02: valid 8 hours). */
@Service
public class TokenService {

    /** Token validity (C-02). */
    public static final Duration VALIDITY = Duration.ofHours(8);

    private final JwtEncoder encoder;
    private final Clock clock;

    @Autowired
    public TokenService(SigningKeys keys) {
        this(keys, Clock.systemUTC());
    }

    TokenService(SigningKeys keys, Clock clock) {
        this.encoder = new NimbusJwtEncoder(new ImmutableJWKSet<>(new JWKSet(keys.signingJwk())));
        this.clock = clock;
    }

    /** A signed token for this account; it carries only the account id and profile. */
    public IssuedToken issue(Account account) {
        Instant now = clock.instant();
        JwsHeader header = JwsHeader.with(SignatureAlgorithm.RS256).keyId(SigningKeys.KEY_ID).type("JWT").build();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(SecurityConfig.ISSUER)
                .audience(List.of(SecurityConfig.AUDIENCE))
                .subject(account.id().toString())
                .claim(SecurityConfig.PROFILE_CLAIM, account.profile().name())
                .issuedAt(now)
                .expiresAt(now.plus(VALIDITY))
                .build();
        String value = encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
        return new IssuedToken(value, VALIDITY.toSeconds());
    }

    /** A token and its validity in seconds. */
    public record IssuedToken(String value, long expiresInSeconds) {

        @Override
        public String toString() {
            return "IssuedToken[expiresIn=" + expiresInSeconds + "]";
        }
    }
}
