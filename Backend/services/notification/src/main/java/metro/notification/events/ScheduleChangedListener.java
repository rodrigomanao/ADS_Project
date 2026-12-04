package metro.notification.events;

import metro.notification.inbox.ScheduleProcessing;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * Consumes {@code ScheduleChanged} (contracts/schedule-consumer.md). The message is acknowledged when this method
 * returns, that is after the commit.
 */
@Component
class ScheduleChangedListener {

    private final JsonMapper json;
    private final ScheduleProcessing processing;

    ScheduleChangedListener(JsonMapper json, ScheduleProcessing processing) {
        this.json = json;
        this.processing = processing;
    }

    @RabbitListener(queues = EventsConfig.SCHEDULE_QUEUE)
    void onMessage(Message message) {
        Delivery.handle(json, message, EventsConfig.SCHEDULE_DEAD_LETTERS, () -> {
            ScheduleChanged event = ScheduleChanged.read(json, message.getBody());
            boolean first = processing.process(event.eventId(), event.change());
            return "timetable change" + (first ? " processed" : " was already processed");
        });
    }
}
