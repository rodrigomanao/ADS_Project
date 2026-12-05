package metro.notification;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/**
 * 011 T026 (FR-016, SC-006; research H-09): no code or migration of this service deletes a history record of TD-06.
 * It reads the sources, so a deleting change is found in review, before it runs.
 */
class NoDeletionTest {

    /** The TD-06 tables this service owns. */
    private static final Set<String> HISTORY = Set.of(
            "subscription", "processed_change", "notification", "schedule_change");

    /** Known deletions, as "file:table", each with its reason. */
    private static final Set<String> KNOWN = Set.of();

    private static final Pattern DELETION =
            Pattern.compile("(?:DELETE\\s+FROM|TRUNCATE(?:\\s+TABLE)?)\\s+(\\w+)", Pattern.CASE_INSENSITIVE);

    @Test
    void nothingDeletesAHistoryRecord() {
        List<String> found = new ArrayList<>();
        for (Path root : List.of(Path.of("src/main/java"), Path.of("src/main/resources/db/migration"))) {
            try (Stream<Path> files = Files.walk(root)) {
                files.filter(Files::isRegularFile).forEach(file -> found.addAll(deletions(file)));
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        }
        assertThat(found).as("deletions of TD-06 tables").isSubsetOf(KNOWN);
    }

    private static List<String> deletions(Path file) {
        List<String> found = new ArrayList<>();
        try {
            Matcher matcher = DELETION.matcher(Files.readString(file));
            while (matcher.find()) {
                String table = matcher.group(1).toLowerCase(Locale.ROOT);
                if (HISTORY.contains(table)) {
                    found.add(file.getFileName() + ":" + table);
                }
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return found;
    }
}
