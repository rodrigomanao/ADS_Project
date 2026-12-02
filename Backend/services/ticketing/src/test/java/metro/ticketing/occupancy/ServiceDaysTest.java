package metro.ticketing.occupancy;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.api.Test;

/** The service day rule shared with the web (lib/service-day.ts). */
class ServiceDaysTest {

    @ParameterizedTest
    @CsvSource({
        "2026-11-30,WEEKDAY",            // Monday
        "2026-11-28,SATURDAY",
        "2026-11-29,SUNDAY_OR_HOLIDAY",  // Sunday
        "2026-12-01,SUNDAY_OR_HOLIDAY",  // Restoration of Independence, a Tuesday
        "2026-12-25,SUNDAY_OR_HOLIDAY",  // Christmas, a Friday
        "2026-04-03,SUNDAY_OR_HOLIDAY",  // Good Friday
        "2026-06-04,SUNDAY_OR_HOLIDAY",  // Corpus Christi
        "2026-07-04,SATURDAY"            // Queen Saint Isabel, Coimbra's municipal holiday: not included
    })
    void typeOfDate(LocalDate date, String expected) {
        assertThat(ServiceDays.typeOf(date)).isEqualTo(expected);
    }

    @Test
    void easterSundays() {
        assertThat(ServiceDays.easter(2026)).isEqualTo(LocalDate.of(2026, 4, 5));
        assertThat(ServiceDays.easter(2027)).isEqualTo(LocalDate.of(2027, 3, 28));
    }
}
