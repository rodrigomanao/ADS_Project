package metro.core.disruptions;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import metro.core.security.ApiException;
import metro.core.security.ErrorCode;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Staff operations of contracts/disruptions-api.yaml. */
@RestController
@RequestMapping("/api/v1/disruptions")
public class DisruptionController {

    private final DisruptionService service;

    DisruptionController(DisruptionService service) {
        this.service = service;
    }

    /** createDisruption (x-access: staff): 201 when recorded, 200 when the request is repeated. */
    @PostMapping
    @PreAuthorize("hasRole('STAFF')")
    ResponseEntity<DisruptionResponse> create(@AuthenticationPrincipal Jwt token,
            @RequestBody NewDisruption request) {
        DisruptionService.Result result = service.create(caller(token), request);
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK)
                .body(DisruptionResponse.from(result.disruption(), service.now()));
    }

    /**
     * listDisruptions (x-access: staff). With {@code from} and {@code to}, only those of that period (011 FR-006);
     * without them, all, as before.
     */
    @GetMapping
    @PreAuthorize("hasRole('STAFF')")
    List<DisruptionResponse> list(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        Instant now = service.now();
        List<Disruption> found = from == null && to == null ? service.list() : service.list(Period.of(from, to));
        return found.stream().map(disruption -> DisruptionResponse.from(disruption, now)).toList();
    }

    /** closeDisruption (x-access: staff): safe to repeat. */
    @PostMapping("/{disruptionId}/closure")
    @PreAuthorize("hasRole('STAFF')")
    DisruptionResponse close(@AuthenticationPrincipal Jwt token, @PathVariable UUID disruptionId) {
        return DisruptionResponse.from(service.close(caller(token), disruptionId), service.now());
    }

    private static UUID caller(Jwt token) {
        try {
            return UUID.fromString(token.getSubject());
        } catch (IllegalArgumentException | NullPointerException invalid) {
            throw new ApiException(ErrorCode.UNAUTHENTICATED);
        }
    }
}
