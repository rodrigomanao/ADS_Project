package metro.core.security;

import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

/**
 * RSA keys generated in memory for tests, so no private key is ever committed (gitleaks would flag it), and a
 * helper that signs tokens the way contracts/access-token.md describes.
 */
public final class TestKeys {

    private static final String PEM = newPrivateKeyPem();
    private static final SigningKeys KEYS = SigningKeys.fromPem(PEM);

    private TestKeys() {
    }

    /** PKCS#8 PEM of the shared test key, as CORE_JWT_PRIVATE_KEY would hold it. */
    public static String privateKeyPem() {
        return PEM;
    }

    public static SigningKeys signingKeys() {
        return KEYS;
    }

    /** A PKCS#8 PEM of a fresh, unrelated key. */
    public static String newPrivateKeyPem() {
        try {
            KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
            generator.initialize(2048);
            KeyPair pair = generator.generateKeyPair();
            String body = Base64.getMimeEncoder(64, "\n".getBytes()).encodeToString(pair.getPrivate().getEncoded());
            return "-----BEGIN PRIVATE KEY-----\n" + body + "\n-----END PRIVATE KEY-----\n";
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /** A valid passenger token signed with the shared test key. */
    public static String token(String profile) {
        return token(KEYS, SecurityConfig.ISSUER, SecurityConfig.AUDIENCE, profile, Instant.now(), Duration.ofHours(8));
    }

    public static String token(SigningKeys keys, String issuer, String audience, String profile, Instant issuedAt,
            Duration validity) {
        NimbusJwtEncoder encoder = new NimbusJwtEncoder(new ImmutableJWKSet<>(new JWKSet(keys.signingJwk())));
        JwsHeader header = JwsHeader.with(SignatureAlgorithm.RS256).keyId(SigningKeys.KEY_ID).build();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(issuer)
                .audience(java.util.List.of(audience))
                .subject("00000000-0000-0000-0000-000000000001")
                .claim(SecurityConfig.PROFILE_CLAIM, profile)
                .issuedAt(issuedAt)
                .expiresAt(issuedAt.plus(validity))
                .build();
        return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }
}
