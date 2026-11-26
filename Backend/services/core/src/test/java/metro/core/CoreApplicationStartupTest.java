package metro.core;

import static org.assertj.core.api.Assertions.assertThat;

import metro.core.security.TestKeys;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * T005: the real application.properties start core against PostgreSQL, Flyway migrates schema core at startup,
 * and the application's connections use schema core (005 O-01, assumed answer of 2026-11-26).
 */
@SpringBootTest
class CoreApplicationStartupTest {

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", PostgresTestSupport.POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", PostgresTestSupport.POSTGRES::getUsername);
        registry.add("spring.datasource.password", PostgresTestSupport.POSTGRES::getPassword);
        registry.add("metro.jwt.private-key", TestKeys::privateKeyPem);
    }

    @Autowired
    private JdbcClient jdbc;

    @Test
    void flywayMigratesSchemaCoreAndConnectionsUseIt() {
        assertThat(jdbc.sql("SELECT current_schema()").query(String.class).single()).isEqualTo("core");
        assertThat(jdbc.sql("SELECT COUNT(*) FROM account").query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("SELECT MAX(version) FROM flyway_schema_history").query(String.class).single())
                .isEqualTo("2");
    }
}
