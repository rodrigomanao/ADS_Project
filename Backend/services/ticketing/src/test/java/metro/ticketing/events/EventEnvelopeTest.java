package metro.ticketing.events;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import metro.ticketing.occupancy.TicketValidated;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

/** 008 contracts/events.md §2 and ticket-validated.md: reading the envelope and the TicketValidated data. */
class EventEnvelopeTest {

    private final JsonMapper json = JsonMapper.builder().build();

    private static final String EXAMPLE = """
            {"eventId":"0b6f5c1e-0000-4000-8000-0000000000a1","eventType":"TicketValidated","version":1,
             "occurredAt":"2026-12-01T08:24:05Z","producer":"ticketing","extra":"ignored",
             "data":{"validationId":"0b6f5c1e-0000-4000-8000-0000000000b2",
                     "validationRequestId":"0b6f5c1e-0000-4000-8000-0000000000c3",
                     "ticketId":"0b6f5c1e-0000-4000-8000-0000000000d4","ticketType":"SINGLE",
                     "tripId":"mm-2026-11-28-s2-DU-0-612","serviceDate":"2026-12-01","lineId":"line-1",
                     "directionId":"outbound","stopId":"stop-portagem","validatedAt":"2026-12-01T08:24:05Z",
                     "futureField":42}}
            """;

    @Test
    void readsTheExampleAndIgnoresUnknownFields() {
        EventEnvelope envelope = json.readValue(EXAMPLE, EventEnvelope.class);

        assertThat(envelope.complete()).isTrue();
        assertThat(envelope.eventType()).isEqualTo("TicketValidated");
        assertThat(envelope.version()).isEqualTo(1);
        TicketValidated validation = TicketValidated.from(envelope.data());
        assertThat(validation.tripId()).isEqualTo("mm-2026-11-28-s2-DU-0-612");
        assertThat(validation.serviceDate()).isEqualTo(LocalDate.of(2026, 12, 1));
        assertThat(validation.lineId()).isEqualTo("line-1");
        assertThat(validation.directionId()).isEqualTo("outbound");
    }

    @Test
    void anEnvelopeWithoutAFieldIsIncomplete() {
        EventEnvelope envelope = json.readValue(EXAMPLE.replace("\"producer\":\"ticketing\",", ""),
                EventEnvelope.class);
        assertThat(envelope.complete()).isFalse();
    }

    @Test
    void dataWithoutATripOrWithABadDateIsRejected() {
        EventEnvelope noTrip = json.readValue(EXAMPLE.replace("\"tripId\":\"mm-2026-11-28-s2-DU-0-612\",", ""),
                EventEnvelope.class);
        assertThatThrownBy(() -> TicketValidated.from(noTrip.data())).isInstanceOf(IllegalArgumentException.class);
        EventEnvelope badDate = json.readValue(EXAMPLE.replace("\"serviceDate\":\"2026-12-01\"",
                "\"serviceDate\":\"01/12/2026\""), EventEnvelope.class);
        assertThatThrownBy(() -> TicketValidated.from(badDate.data())).isInstanceOf(IllegalArgumentException.class);
    }
}
