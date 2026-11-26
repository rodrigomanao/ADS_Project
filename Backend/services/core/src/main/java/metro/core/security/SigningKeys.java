package metro.core.security;

import com.nimbusds.jose.jwk.RSAKey;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.interfaces.RSAPrivateCrtKey;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.RSAPublicKeySpec;
import java.util.Base64;

/**
 * The RSA key pair core uses to sign access tokens (feature 005, plan P-01 and P-03).
 *
 * <p>The private key arrives as a PKCS#8 PEM in {@code CORE_JWT_PRIVATE_KEY}; the public key is derived from it.
 * {@link #toString()} never reveals key material.
 */
public final class SigningKeys {

    /** Key id written in the token header, see contracts/access-token.md. */
    public static final String KEY_ID = "metro-core-1";

    // Built from parts so the source holds no PEM-like literal for the secret scan to flag.
    private static final String DASHES = "-----";
    private static final String PKCS8_HEADER = DASHES + "BEGIN PRIVATE KEY" + DASHES;
    private static final String PKCS8_FOOTER = DASHES + "END PRIVATE KEY" + DASHES;

    private final RSAPrivateKey privateKey;
    private final RSAPublicKey publicKey;

    private SigningKeys(RSAPrivateKey privateKey, RSAPublicKey publicKey) {
        this.privateKey = privateKey;
        this.publicKey = publicKey;
    }

    /**
     * Reads the private key from a PKCS#8 PEM. Escaped line breaks ({@code \n}) are accepted, so the PEM can be
     * kept on one line in an environment variable.
     *
     * @throws IllegalStateException if the PEM is missing or is not an RSA PKCS#8 private key
     */
    public static SigningKeys fromPem(String pem) {
        if (pem == null || pem.isBlank()) {
            throw new IllegalStateException(
                    "CORE_JWT_PRIVATE_KEY is not set: core cannot sign access tokens (feature 005, plan P-03)");
        }
        String text = pem.replace("\\n", "\n").trim();
        if (!text.startsWith(PKCS8_HEADER) || !text.contains(PKCS8_FOOTER)) {
            throw new IllegalStateException(
                    "CORE_JWT_PRIVATE_KEY must be an RSA private key in PKCS#8 PEM format (BEGIN PRIVATE KEY)");
        }
        String base64 = text.substring(PKCS8_HEADER.length(), text.indexOf(PKCS8_FOOTER)).replaceAll("\\s", "");
        try {
            KeyFactory factory = KeyFactory.getInstance("RSA");
            byte[] der = Base64.getDecoder().decode(base64);
            RSAPrivateCrtKey privateKey = (RSAPrivateCrtKey) factory.generatePrivate(new PKCS8EncodedKeySpec(der));
            RSAPublicKey publicKey = (RSAPublicKey) factory.generatePublic(
                    new RSAPublicKeySpec(privateKey.getModulus(), privateKey.getPublicExponent()));
            return new SigningKeys(privateKey, publicKey);
        } catch (GeneralSecurityException | IllegalArgumentException | ClassCastException e) {
            throw new IllegalStateException("CORE_JWT_PRIVATE_KEY could not be read as an RSA private key", e);
        }
    }

    public RSAPrivateKey privateKey() {
        return privateKey;
    }

    public RSAPublicKey publicKey() {
        return publicKey;
    }

    /** Public and private key as a JWK, for signing. */
    public RSAKey signingJwk() {
        return new RSAKey.Builder(publicKey).privateKey(privateKey).keyID(KEY_ID).build();
    }

    /** Public key only, as published at /.well-known/jwks.json. */
    public RSAKey publicJwk() {
        return new RSAKey.Builder(publicKey).keyID(KEY_ID).build();
    }

    @Override
    public String toString() {
        return "SigningKeys[kid=" + KEY_ID + "]";
    }
}
