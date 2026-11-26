package metro.core.account;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import metro.core.security.ApiException;
import metro.core.security.ErrorCode;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

/**
 * Creates passenger accounts (US1; FR-001, FR-002, FR-004). Registration always gives the passenger profile;
 * staff accounts come only from the seed (Q-05). The database's unique email decides between concurrent or
 * repeated requests (P-09).
 */
@Service
public class RegistrationService {

    private final AccountRepository repository;
    private final PasswordEncoder passwordEncoder;

    public RegistrationService(AccountRepository repository, PasswordEncoder passwordEncoder) {
        this.repository = repository;
        this.passwordEncoder = passwordEncoder;
    }

    /**
     * Registers a passenger.
     *
     * @throws ApiException with {@code EMAIL_ALREADY_REGISTERED} if the email is in use, in any letter case
     */
    public Account register(RegistrationRequest request) {
        Account account = new Account(
                UUID.randomUUID(),
                AccountRepository.normalize(request.email()),
                request.name(),
                passwordEncoder.encode(request.password()),
                Profile.PASSENGER,
                OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS));
        try {
            repository.insert(account);
        } catch (DuplicateKeyException duplicate) {
            throw new ApiException(ErrorCode.EMAIL_ALREADY_REGISTERED);
        }
        return account;
    }
}
