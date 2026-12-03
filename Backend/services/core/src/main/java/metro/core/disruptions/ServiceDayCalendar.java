package metro.core.disruptions;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.MonthDay;
import java.util.Set;
import metro.core.timetable.ServiceDayType;

/**
 * The timetable that applies on a date: the same rule as {@code lib/service-day.ts} of the web (P-03), with the
 * national public holidays. Municipal holidays are not included (assumption of 003).
 */
final class ServiceDayCalendar {

    private static final Set<MonthDay> FIXED_HOLIDAYS = Set.of(
            MonthDay.of(1, 1), MonthDay.of(4, 25), MonthDay.of(5, 1), MonthDay.of(6, 10), MonthDay.of(8, 15),
            MonthDay.of(10, 5), MonthDay.of(11, 1), MonthDay.of(12, 1), MonthDay.of(12, 8), MonthDay.of(12, 25));

    private ServiceDayCalendar() {
    }

    static ServiceDayType categoryOf(LocalDate date) {
        if (date.getDayOfWeek() == DayOfWeek.SUNDAY || isPublicHoliday(date)) {
            return ServiceDayType.SUNDAY_OR_HOLIDAY;
        }
        return date.getDayOfWeek() == DayOfWeek.SATURDAY ? ServiceDayType.SATURDAY : ServiceDayType.WEEKDAY;
    }

    private static boolean isPublicHoliday(LocalDate date) {
        LocalDate easter = easter(date.getYear());
        return FIXED_HOLIDAYS.contains(MonthDay.from(date))
                // Good Friday, Easter Sunday, Corpus Christi.
                || date.equals(easter.minusDays(2)) || date.equals(easter) || date.equals(easter.plusDays(60));
    }

    /** Anonymous Gregorian algorithm. */
    private static LocalDate easter(int year) {
        int a = year % 19;
        int b = year / 100;
        int c = year % 100;
        int d = b / 4;
        int e = b % 4;
        int f = (b + 8) / 25;
        int g = (b - f + 1) / 3;
        int h = (19 * a + b - d - g + 15) % 30;
        int i = c / 4;
        int k = c % 4;
        int l = (32 + 2 * e + 2 * i - h - k) % 7;
        int m = (a + 11 * h + 22 * l) / 451;
        int month = (h + l - 7 * m + 114) / 31;
        int day = (h + l - 7 * m + 114) % 31 + 1;
        return LocalDate.of(year, month, day);
    }
}
