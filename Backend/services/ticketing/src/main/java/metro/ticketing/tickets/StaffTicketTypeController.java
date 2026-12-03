package metro.ticketing.tickets;

import jakarta.validation.Valid;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import metro.ticketing.security.ApiException;
import metro.ticketing.security.ErrorCode;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Ticket types as staff maintain them (006 US3; FR-012 to FR-015; tickets-api.yaml). */
@RestController
@RequestMapping("/api/v1/staff/ticket-types")
@PreAuthorize("hasRole('STAFF')")
public class StaffTicketTypeController {

    /** A type with the fields only staff see. */
    public record StaffTicketType(TicketTypeCode code, String name, int priceCents, String conditions, String validity,
            String permittedTrips, boolean onSale, int version, Instant updatedAt) {

        static StaffTicketType of(TicketType type) {
            return new StaffTicketType(type.code(), type.name(), type.priceCents(), type.conditions(),
                    type.code().validity(), type.code().permittedTrips(), type.onSale(), type.version(),
                    type.updatedAt());
        }
    }

    private final TicketTypeRepository types;
    private final Clock clock;

    public StaffTicketTypeController(TicketTypeRepository types, Clock clock) {
        this.types = types;
        this.clock = clock;
    }

    @GetMapping
    public List<StaffTicketType> all() {
        return types.all().stream().map(StaffTicketType::of).toList();
    }

    /** Changes a type; refused when it was changed since the version that was read (FR-015). */
    @PutMapping("/{code}")
    public StaffTicketType update(@PathVariable String code, @Valid @RequestBody TicketTypeUpdate change) {
        TicketTypeCode type = TicketTypeCode.find(code)
                .orElseThrow(() -> new ApiException(ErrorCode.TICKET_TYPE_NOT_FOUND));
        return types.update(type, change, clock.instant())
                .map(StaffTicketType::of)
                .orElseThrow(() -> new ApiException(ErrorCode.TICKET_TYPE_CHANGED));
    }
}
