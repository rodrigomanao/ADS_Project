package metro.core.events;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import metro.core.CoreApplication;
import metro.core.PostgresTestSupport;
import metro.core.RabbitTestSupport;
import metro.core.security.TestKeys;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.AmqpAdmin;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.rabbit.connection.CachingConnectionFactory;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.web.client.RestClient;

/** 004 T029: core with its real settings, with and without the broker (FR-018; FR-019; P-08). */
class EventsStartupTest {

    @Test
    void publishesByItself() throws Exception {
        try (ConfigurableApplicationContext core = start(RabbitTestSupport.host(),
                RabbitTestSupport.RABBIT.getAmqpPort(), "--metro.outbox.interval=200")) {
            var connections = core.getBean(CachingConnectionFactory.class);
            assertThat(connections.isSimplePublisherConfirms()).isTrue();
            assertThat(connections.getRabbitConnectionFactory().getConnectionTimeout()).isEqualTo(2000);
            AmqpAdmin admin = core.getBean(AmqpAdmin.class);
            Queue queue = new Queue("test." + UUID.randomUUID(), false, false, true);
            admin.declareQueue(queue);
            admin.declareBinding(BindingBuilder.bind(queue).to(new TopicExchange("metro.events"))
                    .with("disruption.created.v1"));

            UUID id = add(core);

            Message message = core.getBean(RabbitTemplate.class).receive(queue.getName(), 15_000);
            assertThat(message).isNotNull();
            assertThat(message.getMessageProperties().getMessageId()).isEqualTo(id.toString());
            Instant limit = Instant.now().plus(Duration.ofSeconds(10));
            while (pending(core) > 0 && Instant.now().isBefore(limit)) {
                Thread.sleep(50);
            }
            assertThat(pending(core)).isZero();
        }
    }

    @Test
    void startsAndAnswersWithoutTheBroker() throws Exception {
        try (ConfigurableApplicationContext core = start("127.0.0.1", 1, "--metro.outbox.interval=100")) {
            add(core);
            Thread.sleep(1000);

            int port = ((WebServerApplicationContext) core).getWebServer().getPort();
            String health = RestClient.create("http://127.0.0.1:" + port).get().uri("/health").retrieve()
                    .body(String.class);
            assertThat(health).isNotBlank();
            assertThat(pending(core)).isEqualTo(1);
        }
    }

    @Test
    void publisherCanBeSwitchedOff() {
        try (ConfigurableApplicationContext core = start("127.0.0.1", 1, "--metro.outbox.enabled=false")) {
            assertThat(core.getBeansOfType(OutboxPublisher.class)).isEmpty();
        }
    }

    private static UUID add(ConfigurableApplicationContext core) {
        UUID id = UUID.randomUUID();
        core.getBean(OutboxRepository.class).add(id, "disruption.created.v1",
                "{\"eventId\":\"" + id + "\",\"eventType\":\"DisruptionCreated\",\"version\":1}", Instant.now());
        return id;
    }

    private static int pending(ConfigurableApplicationContext core) {
        return core.getBean(JdbcClient.class).sql("SELECT COUNT(*) FROM outbox_event WHERE published_at IS NULL")
                .query(Integer.class).single();
    }

    /** A database of its own, so that no other test sees its events. */
    private static ConfigurableApplicationContext start(String rabbitHost, int rabbitPort, String... extra) {
        var database = (DriverManagerDataSource) PostgresTestSupport.migratedDatabase();
        List<String> arguments = new ArrayList<>(List.of(
                "--server.port=0",
                "--spring.datasource.url=" + database.getUrl(),
                "--spring.datasource.username=" + database.getUsername(),
                "--spring.datasource.password=" + database.getPassword(),
                "--metro.jwt.private-key=" + TestKeys.privateKeyPem(),
                "--spring.rabbitmq.host=" + rabbitHost,
                "--spring.rabbitmq.port=" + rabbitPort,
                "--spring.rabbitmq.username=" + RabbitTestSupport.RABBIT.getAdminUsername(),
                "--spring.rabbitmq.password=" + RabbitTestSupport.RABBIT.getAdminPassword()));
        arguments.addAll(Arrays.asList(extra));
        return new SpringApplicationBuilder(CoreApplication.class).run(arguments.toArray(String[]::new));
    }
}
