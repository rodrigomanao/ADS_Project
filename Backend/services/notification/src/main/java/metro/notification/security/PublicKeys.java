package metro.notification.security;

import java.security.KeyFactory;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;

/** Reads core's RSA public key from the PEM in {@code METRO_JWT_PUBLIC_KEY} (005 contracts/access-token.md). */
public final class PublicKeys {

    // Built from parts, like core's SigningKeys, so the source holds no PEM-like literal.
    private static final String DASHES = "-----";
    private static final String HEADER = DASHES + "BEGIN PUBLIC KEY" + DASHES;
    private static final String FOOTER = DASHES + "END PUBLIC KEY" + DASHES;

    private PublicKeys() {
    }

    /**
     * Parses an X.509 SubjectPublicKeyInfo PEM. Escaped line breaks ({@code \n}) are accepted.
     *
     * @throws IllegalArgumentException if the text is not an RSA public key in that format
     */
    public static RSAPublicKey fromPem(String pem) {
        String text = pem.replace("\\n", "\n").trim();
        if (!text.startsWith(HEADER) || !text.endsWith(FOOTER)) {
            throw new IllegalArgumentException("METRO_JWT_PUBLIC_KEY must be an RSA public key PEM (BEGIN PUBLIC KEY)");
        }
        String body = text.substring(HEADER.length(), text.length() - FOOTER.length()).replaceAll("\\s", "");
        try {
            return (RSAPublicKey) KeyFactory.getInstance("RSA")
                    .generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(body)));
        } catch (Exception e) {
            throw new IllegalArgumentException("METRO_JWT_PUBLIC_KEY is not a valid RSA public key", e);
        }
    }
}
