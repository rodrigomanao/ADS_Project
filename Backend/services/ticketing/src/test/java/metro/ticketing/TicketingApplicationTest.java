package metro.ticketing;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** The whole application starts against PostgreSQL and RabbitMQ and migrates schema ticketing (008 T002, T005). */
@SpringBootTest
class TicketingApplicationTest {

    @DynamicPropertySource
    static void containers(DynamicPropertyRegistry registry) {
        ContainersSupport.register(registry);
    }

    @Autowired
    private JdbcClient jdbc;

    @Test
    void startsAndMigratesSchemaTicketing() {
        assertThat(jdbc.sql("SELECT current_schema()").query(String.class).single()).isEqualTo("ticketing");
        assertThat(jdbc.sql("""
                        SELECT table_name FROM information_schema.tables WHERE table_schema = 'ticketing'
                        ORDER BY table_name
                        """).query(String.class).list())
                .contains("counted_validation", "outbox_event", "trip_occupancy");
    }
}
