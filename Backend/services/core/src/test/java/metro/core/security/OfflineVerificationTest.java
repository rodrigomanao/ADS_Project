package metro.core.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.security.KeyFactory;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.X509EncodedKeySpec;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;
import metro.core.account.Account;
import metro.core.account.Profile;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;

/**
 * T023: a token issued by core is verified with nothing but the public key from configuration, without any call
 * to core (FR-008, TD-01, SC-004). This is the recipe for ticketing (006) and notification (009):
 *
 * <ol>
 *   <li>read {@code METRO_JWT_PUBLIC_KEY} (X.509 PEM, {@code BEGIN PUBLIC KEY}) and build an {@link RSAPublicKey};
 *   <li>build the decoder with {@link SecurityConfig#jwtDecoderFor(RSAPublicKey)} (RS256 only; issuer, audience and
 *       expiry with 60 s skew) and use {@link SecurityConfig#profileConverter()} for ROLE_PASSENGER / ROLE_STAFF.
 * </ol>
 */
class OfflineVerificationTest {

    @Test
    void tokenFromCoreIsVerifiedWithThePublicKeyAlone() throws Exception {
        UUID accountId = UUID.randomUUID();
        String token = new TokenService(TestKeys.signingKeys()).issue(account(accountId, Profile.STAFF)).value();

        JwtDecoder decoder = SecurityConfig.jwtDecoderFor(publicKeyFromPem(publicKeyPem()));
        Jwt jwt = decoder.decode(token);

        assertThat(jwt.getSubject()).isEqualTo(accountId.toString());
        assertThat(jwt.getClaimAsString(SecurityConfig.PROFILE_CLAIM)).isEqualTo("STAFF");
        // Spring Security 7 also adds a FACTOR_BEARER authority to every bearer token; only the role matters here.
        assertThat(SecurityConfig.profileConverter().convert(jwt).getAuthorities())
                .extracting(Object::toString).contains("ROLE_STAFF").doesNotContain("ROLE_PASSENGER");
    }

    @Test
    void tokenFromAnotherKeyOrExpiredIsRejected() throws Exception {
        JwtDecoder decoder = SecurityConfig.jwtDecoderFor(publicKeyFromPem(publicKeyPem()));
        SigningKeys other = SigningKeys.fromPem(TestKeys.newPrivateKeyPem());

        assertThrows(JwtException.class, () -> decoder.decode(TestKeys.token(other, SecurityConfig.ISSUER,
                SecurityConfig.AUDIENCE, "STAFF", Instant.now(), Duration.ofHours(8))));
        assertThrows(JwtException.class, () -> decoder.decode(TestKeys.token(TestKeys.signingKeys(),
                SecurityConfig.ISSUER, SecurityConfig.AUDIENCE, "STAFF", Instant.now().minus(Duration.ofHours(9)),
                Duration.ofHours(8))));
    }

    /** The PEM that METRO_JWT_PUBLIC_KEY holds, as produced by {@code openssl pkey -pubout}. */
    private static String publicKeyPem() {
        String body = Base64.getMimeEncoder(64, "\n".getBytes())
                .encodeToString(TestKeys.signingKeys().publicKey().getEncoded());
        return "-----BEGIN PUBLIC KEY-----\n" + body + "\n-----END PUBLIC KEY-----\n";
    }

    private static RSAPublicKey publicKeyFromPem(String pem) throws Exception {
        String base64 = pem.replace("-----BEGIN PUBLIC KEY-----", "").replace("-----END PUBLIC KEY-----", "")
                .replaceAll("\\s", "");
        return (RSAPublicKey) KeyFactory.getInstance("RSA")
                .generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(base64)));
    }

    private static Account account(UUID id, Profile profile) {
        return new Account(id, "x@example.test", "X", "hash", profile, java.time.OffsetDateTime.now());
    }
}
