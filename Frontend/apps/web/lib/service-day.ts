import type { ServiceDayType } from "./core-api";

/**
 * Local time of the network (Portugal mainland) and the timetable that applies on a date.
 *
 * Metro Mondego publishes three timetables: weekdays, Saturdays, and "Sundays and public holidays"
 * (`trips-Dom.json`, "Domingos e feriados" in the official planner). The public holidays used here are the
 * national ones of the Portuguese Labour Code (art. 234); municipal holidays (Coimbra, Lousã, Miranda do
 * Corvo) are not included. That is an assumption recorded on 2026-12-01, to be confirmed with the operator.
 */
export const NETWORK_TIME_ZONE = "Europe/Lisbon";

export type LocalMoment = {
  /** Calendar date in Lisbon, YYYY-MM-DD. */
  date: string;
  /** Minutes since midnight in Lisbon. */
  minutes: number;
};

export function lisbonNow(now: Date = new Date()): LocalMoment {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: NETWORK_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** The date before a YYYY-MM-DD date. */
export function previousDate(date: string): string {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

/** Easter Sunday of a year (anonymous Gregorian algorithm), as YYYY-MM-DD. */
function easter(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

const FIXED_HOLIDAYS = ["01-01", "04-25", "05-01", "06-10", "08-15", "10-05", "11-01", "12-01", "12-08", "12-25"];

export function isPublicHoliday(date: string): boolean {
  if (FIXED_HOLIDAYS.includes(date.slice(5))) return true;
  const sunday = easter(Number(date.slice(0, 4)));
  const shifted = (days: number) => {
    const day = new Date(sunday);
    day.setUTCDate(day.getUTCDate() + days);
    return day.toISOString().slice(0, 10);
  };
  // Good Friday, Easter Sunday, Corpus Christi.
  return [shifted(-2), shifted(0), shifted(60)].includes(date);
}

export function serviceDayOf(date: string): ServiceDayType {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (weekday === 0 || isPublicHoliday(date)) return "SUNDAY_OR_HOLIDAY";
  return weekday === 6 ? "SATURDAY" : "WEEKDAY";
}
