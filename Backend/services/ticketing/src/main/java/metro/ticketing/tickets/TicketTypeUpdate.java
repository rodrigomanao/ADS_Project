package metro.ticketing.tickets;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * What staff may change of a ticket type (006 FR-012, FR-014; tickets-api.yaml). The texts are trimmed first.
 *
 * @param version the version that was read (FR-015)
 */
public record TicketTypeUpdate(@NotBlank @Size(max = 100) String name,
        @NotNull @Min(value = 1, message = PRICE_RANGE) @Max(value = 100_000, message = PRICE_RANGE)
        Integer priceCents,
        @NotBlank @Size(max = 1000) String conditions, @NotNull Boolean onSale, @NotNull Integer version) {

    private static final String PRICE_RANGE = "must be between 0.01 and 1000.00 euros";

    public TicketTypeUpdate {
        name = name == null ? null : name.strip();
        conditions = conditions == null ? null : conditions.strip();
    }
}
