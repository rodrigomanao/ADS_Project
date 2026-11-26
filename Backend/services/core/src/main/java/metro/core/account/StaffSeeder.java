package metro.core.account;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Creates the staff accounts listed in {@code STAFF_SEED_ACCOUNTS} at startup (Q-05, P-07), if they do not exist.
 *
 * <p>Format: entries separated by {@code ;}, each {@code email:name:password}. The password is everything after
 * the second colon, so it may contain colons; the name may not. Existing accounts are left unchanged. Passwords
 * are never logged (FR-012).
 */
@Component
public class StaffSeeder implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(StaffSeeder.class);

    private final AccountRepository repository;
    private final PasswordEncoder passwordEncoder;
    private final String entries;

    public StaffSeeder(AccountRepository repository, PasswordEncoder passwordEncoder,
            @Value("${metro.staff-seed.accounts:}") String entries) {
        this.repository = repository;
        this.passwordEncoder = passwordEncoder;
        this.entries = entries;
    }

    @Override
    public void run(ApplicationArguments arguments) {
        if (entries == null || entries.isBlank()) {
            return;
        }
        String[] list = entries.split(";");
        for (int index = 0; index < list.length; index++) {
            if (!list[index].isBlank()) {
                seed(list[index], index + 1);
            }
        }
    }

    private void seed(String entry, int position) {
        String[] parts = entry.split(":", 3);
        if (parts.length != 3 || parts[0].isBlank() || parts[1].isBlank() || parts[2].isEmpty()) {
            throw new IllegalStateException("STAFF_SEED_ACCOUNTS entry " + position
                    + " is not in the form email:name:password");
        }
        String email = AccountRepository.normalize(parts[0]);
        if (repository.findByEmail(email).isPresent()) {
            return;
        }
        repository.insert(new Account(UUID.randomUUID(), email, parts[1].trim(),
                passwordEncoder.encode(parts[2].trim()), Profile.STAFF,
                OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS)));
        LOG.info("Seeded staff account {}", email);
    }
}
