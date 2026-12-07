package metro.ticketing.tickets;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.util.UUID;

/**
 * What a passenger asks to buy (tickets-api.yaml).
 *
 * @param purchaseRequestId the request key, the same on every retry (FR-005)
 * @param priceCents the price shown to the passenger (FR-008)
 */
public record PurchaseRequest(@NotNull UUID purchaseRequestId, @NotBlank @Size(max = 20) String ticketType,
        @NotNull @Positive Integer priceCents) {
}
