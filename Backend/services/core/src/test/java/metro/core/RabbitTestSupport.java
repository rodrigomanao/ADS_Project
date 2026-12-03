package metro.core;

import java.io.IOException;
import org.springframework.amqp.rabbit.connection.CachingConnectionFactory;
import org.springframework.amqp.rabbit.connection.CachingConnectionFactory.ConfirmType;
import org.testcontainers.containers.Container.ExecResult;
import org.testcontainers.rabbitmq.RabbitMQContainer;

/**
 * One RabbitMQ container (same version as infra/dev/compose.yaml) shared by the event tests. Requires Docker.
 * The broker can be stopped and started inside its container, so its port stays the same.
 */
public final class RabbitTestSupport {

    public static final RabbitMQContainer RABBIT = new RabbitMQContainer("rabbitmq:4.1-management-alpine");

    static {
        RABBIT.start();
    }

    private RabbitTestSupport() {
    }

    /** "localhost" may resolve to IPv6 first on Windows, as for PostgreSQL. */
    public static String host() {
        return "localhost".equals(RABBIT.getHost()) ? "127.0.0.1" : RABBIT.getHost();
    }

    /** A connection as core has it: confirms, and 2 seconds to connect. */
    public static CachingConnectionFactory connections() {
        CachingConnectionFactory factory = new CachingConnectionFactory(host(), RABBIT.getAmqpPort());
        factory.setUsername(RABBIT.getAdminUsername());
        factory.setPassword(RABBIT.getAdminPassword());
        factory.setPublisherConfirmType(ConfirmType.SIMPLE);
        factory.setConnectionTimeout(2000);
        return factory;
    }

    public static void stopBroker() {
        control("stop_app");
    }

    public static void startBroker() {
        control("start_app");
        control("await_startup");
    }

    private static void control(String command) {
        try {
            ExecResult result = RABBIT.execInContainer("rabbitmqctl", command);
            if (result.getExitCode() != 0) {
                throw new IllegalStateException(result.getStderr());
            }
        } catch (IOException e) {
            throw new IllegalStateException(e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }
}
