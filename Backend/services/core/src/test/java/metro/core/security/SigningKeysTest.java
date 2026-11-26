package metro.core.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

/** T007: key loading from CORE_JWT_PRIVATE_KEY, and core refusing to start without it (plan P-03). */
class SigningKeysTest {

    private final ApplicationContextRunner context =
            new ApplicationContextRunner().withUserConfiguration(SigningKeysConfig.class);

    @Test
    void readsPkcs8PemAndDerivesTheMatchingPublicKey() {
        SigningKeys keys = SigningKeys.fromPem(TestKeys.privateKeyPem());

        assertEquals(keys.privateKey().getModulus(), keys.publicKey().getModulus());
        assertEquals(2048, keys.publicKey().getModulus().bitLength());
        assertEquals(SigningKeys.KEY_ID, keys.publicJwk().getKeyID());
        assertThat(keys.publicJwk().isPrivate()).isFalse();
    }

    @Test
    void acceptsPemWithEscapedLineBreaksAsInAOneLineVariable() {
        String oneLine = TestKeys.privateKeyPem().replace("\n", "\\n");

        assertEquals(TestKeys.signingKeys().publicKey(), SigningKeys.fromPem(oneLine).publicKey());
    }

    @Test
    void rejectsMissingKeyWithAClearMessage() {
        IllegalStateException error = assertThrows(IllegalStateException.class, () -> SigningKeys.fromPem("  "));

        assertThat(error.getMessage()).contains("CORE_JWT_PRIVATE_KEY is not set");
    }

    @Test
    void rejectsKeysThatAreNotPkcs8() {
        String pkcs1 = "-----BEGIN RSA PRIVATE KEY-----\nAAAA\n-----END RSA PRIVATE KEY-----";

        assertThrows(IllegalStateException.class, () -> SigningKeys.fromPem(pkcs1));
        assertThrows(IllegalStateException.class,
                () -> SigningKeys.fromPem("-----BEGIN PRIVATE KEY-----\nnot-base64!\n-----END PRIVATE KEY-----"));
    }

    @Test
    void neverPrintsKeyMaterial() {
        assertEquals("SigningKeys[kid=metro-core-1]", TestKeys.signingKeys().toString());
    }

    @Test
    void contextFailsToStartWithoutTheKey() {
        context.run(started -> {
            assertThat(started).hasFailed();
            assertThat(started.getStartupFailure()).rootCause()
                    .hasMessageContaining("CORE_JWT_PRIVATE_KEY is not set");
        });
    }

    @Test
    void contextStartsWithTheKey() {
        context.withPropertyValues("metro.jwt.private-key=" + TestKeys.privateKeyPem().replace("\n", "\\n"))
                .run(started -> assertThat(started).hasSingleBean(SigningKeys.class));
    }
}
