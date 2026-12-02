package metro.ticketing.tickets;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Ticket types on sale; public (006 FR-002, A-01; tickets-api.yaml). */
@RestController
@RequestMapping("/api/v1/ticket-types")
public class TicketTypeController {

    /** A type as passengers see it. */
    public record OnSale(TicketTypeCode code, String name, int priceCents, String conditions, String validity,
            String permittedTrips) {
    }

    private final TicketTypeRepository types;

    public TicketTypeController(TicketTypeRepository types) {
        this.types = types;
    }

    @GetMapping
    public List<OnSale> onSale() {
        return types.all().stream()
                .filter(TicketType::onSale)
                .map(type -> new OnSale(type.code(), type.name(), type.priceCents(), type.conditions(),
                        type.code().validity(), type.code().permittedTrips()))
                .toList();
    }
}
