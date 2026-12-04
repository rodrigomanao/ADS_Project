package metro.notification.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import metro.notification.TestTokens;
import org.junit.jupiter.api.Test;

class PublicKeysTest {

    @Test
    void readsPemWithRealOrEscapedLineBreaks() {
        String pem = TestTokens.publicKeyPem();
        assertThat(PublicKeys.fromPem(pem).getAlgorithm()).isEqualTo("RSA");
        assertThat(PublicKeys.fromPem(pem.replace("\n", "\\n"))).isEqualTo(PublicKeys.fromPem(pem));
    }

    @Test
    void refusesAnythingElse() {
        assertThatThrownBy(() -> PublicKeys.fromPem("not a key")).isInstanceOf(IllegalArgumentException.class);
    }
}
