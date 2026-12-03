package metro.notification;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.PlainJWT;
import com.nimbusds.jwt.SignedJWT;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.NoSuchAlgorithmException;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.List;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

/**
 * An RSA key generated in memory (no key is committed) and tokens signed the way core signs them
 * (005 contracts/access-token.md), to test the offline verification.
 */
public final class TestTokens {

    /** The account of {@link #token(String)}. */
    public static final String ACCOUNT = "00000000-0000-0000-0000-000000000001";

    // Written here, not taken from the code under test.
    private static final String ISSUER = "metro-core";
    private static final String AUDIENCE = "metro";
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
        return sign(KEYS, ISSUER, AUDIENCE, profile, ACCOUNT, Instant.now());
    }

    /** A valid passenger token of one account. */
    public static String passenger(String account) {
        return sign(KEYS, ISSUER, AUDIENCE, "PASSENGER", account, Instant.now());
    }

    /** Like {@link #token}, with the same key id, but signed with a key that is not core's. */
    public static String tokenSignedWithAnotherKey(String profile) {
        return sign(OTHER_KEYS, ISSUER, AUDIENCE, profile, ACCOUNT, Instant.now());
    }

    public static String tokenFromIssuer(String issuer, String profile) {
        return sign(KEYS, issuer, AUDIENCE, profile, ACCOUNT, Instant.now());
    }

    public static String tokenForAudience(String audience, String profile) {
        return sign(KEYS, ISSUER, audience, profile, ACCOUNT, Instant.now());
    }

    /** Expired one hour ago, well beyond the 60 seconds of clock skew. */
    public static String expiredToken(String profile) {
        return sign(KEYS, ISSUER, AUDIENCE, profile, ACCOUNT,
                Instant.now().minus(VALIDITY).minus(Duration.ofHours(1)));
    }

    /** HS256 with the public key as the shared secret: the algorithm confusion attack. */
    public static String tokenSignedWithThePublicKeyAsSecret(String profile) {
        try {
            SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), claims(profile));
            jwt.sign(new MACSigner(publicKeyPem().getBytes(StandardCharsets.UTF_8)));
            return jwt.serialize();
        } catch (JOSEException e) {
            throw new IllegalStateException(e);
        }
    }

    /** A token whose header says it has no signature. */
    public static String unsignedToken(String profile) {
        return new PlainJWT(claims(profile)).serialize();
    }

    private static JWTClaimsSet claims(String profile) {
        return new JWTClaimsSet.Builder().issuer(ISSUER).audience(AUDIENCE).subject(ACCOUNT)
                .claim("profile", profile).issueTime(Date.from(Instant.now()))
                .expirationTime(Date.from(Instant.now().plus(VALIDITY))).build();
    }

    private static String sign(KeyPair keys, String issuer, String audience, String profile, String account,
            Instant issuedAt) {
        RSAKey jwk = new RSAKey.Builder((RSAPublicKey) keys.getPublic())
                .privateKey((RSAPrivateKey) keys.getPrivate()).keyID("metro-core-1").build();
        NimbusJwtEncoder encoder = new NimbusJwtEncoder(new ImmutableJWKSet<>(new JWKSet(jwk)));
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(issuer)
                .audience(List.of(audience))
                .subject(account)
                .claim("profile", profile)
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
