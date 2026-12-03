package metro.core.timetable;

import metro.core.security.TestKeys;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** The staff maintenance tests (T018, T030) on H2 in PostgreSQL mode, as since 2026-12-02. */
class TimetableMaintenanceApiIntegrationTest extends AbstractTimetableMaintenanceApiTest {

    @DynamicPropertySource
    static void applicationProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url",
                () -> "jdbc:h2:mem:timetable_maintenance;MODE=PostgreSQL;DB_CLOSE_DELAY=-1");
        registry.add("spring.datasource.username", () -> "sa");
        registry.add("spring.datasource.password", () -> "");
        registry.add("spring.datasource.hikari.schema", () -> "PUBLIC");
        registry.add("spring.flyway.schemas", () -> "PUBLIC");
        registry.add("spring.flyway.default-schema", () -> "PUBLIC");
        registry.add("metro.jwt.private-key", TestKeys::privateKeyPem);
    }
}
