package metro.ticketing;

import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.NoSuchAlgorithmException;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import metro.ticketing.security.SecurityConfig;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

/**
 * An RSA key generated in memory (no key is committed) and tokens signed the way core signs them
 * (005 contracts/access-token.md), to test ticketing's offline verification.
 */
public final class TestTokens {

    private static final KeyPair KEYS = generate();
    private static final KeyPair OTHER_KEYS = generate();
    private static final Duration VALIDITY = Duration.ofHours(8);

    private TestTokens() {
    }

    /** The public key as METRO_JWT_PUBLIC_KEY holds it. */
    public static String publicKeyPem() {
        String body = Base64.getMimeEncoder(64, "\n".getBytes()).encodeToString(KEYS.getPublic().getEncoded());
        return "-----BEGIN PUBLIC KEY-----\n" + body + "\n-----END PUBLIC KEY-----\n";
    }

    /** A valid token of the given profile (PASSENGER or STAFF). */
    public static String token(String profile) {
        return sign(KEYS, SecurityConfig.ISSUER, SecurityConfig.AUDIENCE, profile, Instant.now());
    }

    /** Like {@link #token}, with the same key id, but signed with a key that is not core's. */
    public static String tokenSignedWithAnotherKey(String profile) {
        return sign(OTHER_KEYS, SecurityConfig.ISSUER, SecurityConfig.AUDIENCE, profile, Instant.now());
    }

    public static String tokenFromIssuer(String issuer, String profile) {
        return sign(KEYS, issuer, SecurityConfig.AUDIENCE, profile, Instant.now());
    }

    public static String tokenForAudience(String audience, String profile) {
        return sign(KEYS, SecurityConfig.ISSUER, audience, profile, Instant.now());
    }

    /** Expired one hour ago, well beyond the 60 seconds of clock skew. */
    public static String expiredToken(String profile) {
        return sign(KEYS, SecurityConfig.ISSUER, SecurityConfig.AUDIENCE, profile,
                Instant.now().minus(VALIDITY).minus(Duration.ofHours(1)));
    }

    private static String sign(KeyPair keys, String issuer, String audience, String profile, Instant issuedAt) {
        RSAKey jwk = new RSAKey.Builder((RSAPublicKey) keys.getPublic())
                .privateKey((RSAPrivateKey) keys.getPrivate()).keyID("metro-core-1").build();
        NimbusJwtEncoder encoder = new NimbusJwtEncoder(new ImmutableJWKSet<>(new JWKSet(jwk)));
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(issuer)
                .audience(List.of(audience))
                .subject("00000000-0000-0000-0000-000000000001")
                .claim(SecurityConfig.PROFILE_CLAIM, profile)
                .issuedAt(issuedAt)
                .expiresAt(issuedAt.plus(VALIDITY))
                .build();
        JwsHeader header = JwsHeader.with(SignatureAlgorithm.RS256).keyId("metro-core-1").build();
        return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }

    private static KeyPair generate() {
        try {
            KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
            generator.initialize(2048);
            return generator.generateKeyPair();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
