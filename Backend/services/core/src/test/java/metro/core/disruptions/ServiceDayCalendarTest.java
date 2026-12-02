package metro.core.disruptions;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import metro.core.timetable.ServiceDayType;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** 004 T006: the same list of dates is checked by the web, in tests/timetables.test.ts (P-03). */
class ServiceDayCalendarTest {

    @ParameterizedTest
    @CsvSource({
        "2026-01-01, SUNDAY_OR_HOLIDAY",
        "2026-04-03, SUNDAY_OR_HOLIDAY",
        "2026-04-05, SUNDAY_OR_HOLIDAY",
        "2026-04-25, SUNDAY_OR_HOLIDAY",
        "2026-05-01, SUNDAY_OR_HOLIDAY",
        "2026-06-04, SUNDAY_OR_HOLIDAY",
        "2026-06-10, SUNDAY_OR_HOLIDAY",
        "2026-08-15, SUNDAY_OR_HOLIDAY",
        "2026-10-05, SUNDAY_OR_HOLIDAY",
        "2026-11-01, SUNDAY_OR_HOLIDAY",
        "2026-11-30, WEEKDAY",
        "2026-12-01, SUNDAY_OR_HOLIDAY",
        "2026-12-02, WEEKDAY",
        "2026-12-04, WEEKDAY",
        "2026-12-05, SATURDAY",
        "2026-12-06, SUNDAY_OR_HOLIDAY",
        "2026-12-08, SUNDAY_OR_HOLIDAY",
        "2026-12-25, SUNDAY_OR_HOLIDAY",
        "2027-01-01, SUNDAY_OR_HOLIDAY",
        "2027-03-25, WEEKDAY",
        "2027-03-26, SUNDAY_OR_HOLIDAY",
        "2027-03-27, SATURDAY",
        "2027-03-28, SUNDAY_OR_HOLIDAY",
        "2027-04-25, SUNDAY_OR_HOLIDAY",
        "2027-05-01, SUNDAY_OR_HOLIDAY",
        "2027-05-27, SUNDAY_OR_HOLIDAY",
        "2027-05-28, WEEKDAY",
        "2027-06-10, SUNDAY_OR_HOLIDAY",
        "2027-08-15, SUNDAY_OR_HOLIDAY",
        "2027-10-05, SUNDAY_OR_HOLIDAY",
        "2027-11-01, SUNDAY_OR_HOLIDAY",
        "2027-12-01, SUNDAY_OR_HOLIDAY",
        "2027-12-08, SUNDAY_OR_HOLIDAY",
        "2027-12-25, SUNDAY_OR_HOLIDAY"
    })
    void categoryOfADate(LocalDate date, ServiceDayType expected) {
        assertThat(ServiceDayCalendar.categoryOf(date)).isEqualTo(expected);
    }
}
