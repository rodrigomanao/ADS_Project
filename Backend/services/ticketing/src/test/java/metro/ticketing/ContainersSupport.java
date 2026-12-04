package metro.ticketing;

import org.springframework.test.context.DynamicPropertyRegistry;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.rabbitmq.RabbitMQContainer;

/**
 * PostgreSQL 17 and RabbitMQ 4.1, the versions of infra/dev/compose.yaml, shared by every Spring test of
 * ticketing (008 tasks T003). Requires Docker.
 */
public final class ContainersSupport {

    /**
     * Every cached Spring test context keeps its own pool of 10 connections; the default limit of 100 is reached once
     * the test suite has about ten contexts (007 added two), so the limit is raised for tests only.
     */
    public static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine")
            .withCommand("postgres", "-c", "max_connections=300");
    public static final RabbitMQContainer RABBIT = new RabbitMQContainer("rabbitmq:4.1-management-alpine");

    static {
        POSTGRES.start();
        RABBIT.start();
    }

    private ContainersSupport() {
    }

    /** Points the application at the containers, with short waits so retries finish quickly in tests. */
    public static void register(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url",
                () -> POSTGRES.getJdbcUrl().replace("//localhost:", "//127.0.0.1:"));
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.rabbitmq.host", RABBIT::getHost);
        registry.add("spring.rabbitmq.port", RABBIT::getAmqpPort);
        registry.add("spring.rabbitmq.username", RABBIT::getAdminUsername);
        registry.add("spring.rabbitmq.password", RABBIT::getAdminPassword);
        registry.add("spring.rabbitmq.listener.simple.retry.initial-interval", () -> "50ms");
        registry.add("spring.rabbitmq.listener.simple.retry.max-interval", () -> "100ms");
        registry.add("metro.outbox.interval", () -> "200");
        registry.add("metro.jwt.public-key", TestTokens::publicKeyPem);
    }
}
