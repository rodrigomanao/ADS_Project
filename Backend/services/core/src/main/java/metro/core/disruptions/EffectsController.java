package metro.core.disruptions;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import metro.core.security.ApiError;
import metro.core.security.ApiException;
import metro.core.security.ErrorCode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.transaction.TransactionException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** The public operation of contracts/disruptions-api.yaml. Its failure must not reach the timetables (FR-019). */
@RestController
public class EffectsController {

    private static final Logger LOG = LoggerFactory.getLogger(EffectsController.class);

    private final DisruptionService service;

    EffectsController(DisruptionService service) {
        this.service = service;
    }

    /** getEffects (x-access: public): today's or yesterday's date in Lisbon. */
    @GetMapping("/api/v1/disruptions/effects")
    DisruptionEffects.Answer effects(@RequestParam String serviceDate) {
        LocalDate date = parse(serviceDate);
        try {
            return service.effects(date).orElseThrow(EffectsController::refused);
        } catch (DataAccessException | TransactionException failure) {
            LOG.warn("Disruption effects cannot be read: {}", failure.getClass().getName());
            throw new ApiException(ErrorCode.SERVICE_UNAVAILABLE);
        }
    }

    private static LocalDate parse(String date) {
        try {
            return LocalDate.parse(date);
        } catch (DateTimeParseException invalid) {
            throw refused();
        }
    }

    private static ApiException refused() {
        return new ApiException(List.of(new ApiError.FieldMessage("serviceDate", "must be today or yesterday")));
    }
}
