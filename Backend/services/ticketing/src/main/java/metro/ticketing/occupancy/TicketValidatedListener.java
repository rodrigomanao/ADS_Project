package metro.ticketing.occupancy;

import java.nio.charset.StandardCharsets;
import metro.ticketing.events.EventEnvelope;
import metro.ticketing.events.EventsConfig;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.AmqpRejectAndDontRequeueException;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/**
 * Consumes {@code TicketValidated} for occupancy (008 US1; contracts/events.md §3). The message is acknowledged
 * when this method returns, that is after the count is committed. Outcomes:
 * <ul>
 *   <li>counted or already counted: acknowledged;</li>
 *   <li>a trip that does not exist on that service day: logged and acknowledged, never counted (FR-013);</li>
 *   <li>a malformed message: sent to the dead-letter queue at once;</li>
 *   <li>core unavailable or a database failure: thrown, so the container retries it (at most 5 times, with a
 *       growing wait) and then sends it to the dead-letter queue.</li>
 * </ul>
 */
@Component
public class TicketValidatedListener {

    private static final Logger LOG = LoggerFactory.getLogger(TicketValidatedListener.class);

    private final JsonMapper json;
    private final TripCatalogue trips;
    private final OccupancyCounter counter;

    public TicketValidatedListener(JsonMapper json, TripCatalogue trips, OccupancyCounter counter) {
        this.json = json;
        this.trips = trips;
        this.counter = counter;
    }

    @RabbitListener(queues = EventsConfig.OCCUPANCY_QUEUE)
    public void onMessage(Message message) {
        TicketValidated validation = read(message);
        if (!trips.exists(validation.lineId(), validation.directionId(), validation.serviceDate(),
                validation.tripId())) {
            LOG.warn("Validation {} names trip {} that does not run on {} ({} {}); not counted",
                    validation.validationId(), validation.tripId(), validation.serviceDate(), validation.lineId(),
                    validation.directionId());
            return;
        }
        OccupancyCounter.Outcome outcome = counter.count(validation);
        LOG.debug("Validation {} for trip {} on {}: {}", validation.validationId(), validation.tripId(),
                validation.serviceDate(), outcome);
    }

    private TicketValidated read(Message message) {
        try {
            EventEnvelope envelope = json.readValue(
                    new String(message.getBody(), StandardCharsets.UTF_8), EventEnvelope.class);
            if (!envelope.complete() || !"TicketValidated".equals(envelope.eventType()) || envelope.version() != 1) {
                throw new IllegalArgumentException("Not a TicketValidated v1 envelope");
            }
            return TicketValidated.from(envelope.data());
        } catch (JacksonException | IllegalArgumentException e) {
            LOG.warn("Malformed TicketValidated message {}; sent to the dead-letter queue",
                    message.getMessageProperties().getMessageId());
            throw new AmqpRejectAndDontRequeueException("Malformed TicketValidated message", e);
        }
    }
}
