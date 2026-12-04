package metro.notification;

import org.springframework.test.context.DynamicPropertyRegistry;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.rabbitmq.RabbitMQContainer;

/**
 * PostgreSQL 17 and RabbitMQ 4.1, the versions of infra/dev/compose.yaml, shared by every Spring test of
 * notification (009 T004). Requires Docker.
 */
public final class ContainersSupport {

    public static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");
    public static final RabbitMQContainer RABBIT = new RabbitMQContainer("rabbitmq:4.1-management-alpine");

    static {
        POSTGRES.start();
        RABBIT.start();
    }

    private ContainersSupport() {
    }

    /** Points the application at the containers. */
    public static void register(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url",
                () -> POSTGRES.getJdbcUrl().replace("//localhost:", "//127.0.0.1:"));
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.rabbitmq.host", RABBIT::getHost);
        registry.add("spring.rabbitmq.port", RABBIT::getAmqpPort);
        registry.add("spring.rabbitmq.username", RABBIT::getAdminUsername);
        registry.add("spring.rabbitmq.password", RABBIT::getAdminPassword);
        // One context at a time consumes the queue: only tests that ask for it (T025).
        registry.add("spring.rabbitmq.listener.simple.auto-startup", () -> false);
        registry.add("metro.jwt.public-key", TestTokens::publicKeyPem);
    }
}
