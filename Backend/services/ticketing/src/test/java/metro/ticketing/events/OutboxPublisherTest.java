package metro.ticketing.events;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import metro.ticketing.ContainersSupport;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.AmqpAdmin;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** Research R-03: an outbox row is published, persistent and with its id, then marked published. */
@SpringBootTest
class OutboxPublisherTest {

    @DynamicPropertySource
    static void containers(DynamicPropertyRegistry registry) {
        ContainersSupport.register(registry);
    }

    @Autowired
    private OutboxRepository outbox;

    @Autowired
    private RabbitTemplate rabbit;

    @Autowired
    private AmqpAdmin admin;

    @Autowired
    private JdbcClient jdbc;

    @Test
    void publishesAndMarksPublished() {
        String key = "test.outbox." + UUID.randomUUID().toString().substring(0, 8);
        String queue = admin.declareQueue(new Queue("", false, true, false));
        admin.declareBinding(BindingBuilder.bind(new Queue(queue)).to(new TopicExchange(EventsConfig.EXCHANGE))
                .with(key));
        UUID id = UUID.randomUUID();
        String payload = "{\"eventId\":\"" + id + "\",\"eventType\":\"Test\",\"version\":1}";

        outbox.add(id, key, payload, Instant.now());

        Message message = rabbit.receive(queue, Duration.ofSeconds(15).toMillis());
        assertThat(message).isNotNull();
        assertThat(message.getMessageProperties().getMessageId()).isEqualTo(id.toString());
        assertThat(message.getMessageProperties().getType()).isEqualTo("Test");
        assertThat(message.getMessageProperties().getContentType()).isEqualTo("application/json");
        assertThat(new String(message.getBody(), StandardCharsets.UTF_8)).contains(id.toString());
        await().atMost(Duration.ofSeconds(10)).until(() -> jdbc
                .sql("SELECT published_at IS NOT NULL FROM outbox_event WHERE event_id = :id")
                .param("id", id).query(Boolean.class).single());
    }
}
