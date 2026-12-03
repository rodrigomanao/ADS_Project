package metro.core.timetable;

import metro.core.PostgresTestSupport;
import metro.core.security.TestKeys;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * The staff maintenance tests (T018, T030) again on PostgreSQL (Testcontainers), the database the stack runs on:
 * H2 accepted a value that PostgreSQL refuses (found by the staff e2e journey on 2026-12-03).
 */
class TimetableMaintenancePostgresIntegrationTest extends AbstractTimetableMaintenanceApiTest {

    @DynamicPropertySource
    static void applicationProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", PostgresTestSupport::jdbcUrl);
        registry.add("spring.datasource.username", PostgresTestSupport.POSTGRES::getUsername);
        registry.add("spring.datasource.password", PostgresTestSupport.POSTGRES::getPassword);
        registry.add("metro.jwt.private-key", TestKeys::privateKeyPem);
    }
}
