import { delayAt, tripMarks, type Effects, type TripMarks } from "./disruption-effects";
import type { ServiceDayType, TimetableData } from "./core-api";
import { previousDate, type LocalMoment } from "./service-day";
import type { OccupancyLevel } from "./ticketing-api";

/** A timetable of one line and direction, as `core` returns it, with the line it belongs to. */
export type LineTimetable = TimetableData & { designation: string };

export type Departure = {
  lineId: string;
  designation: string;
  directionId: string;
  tripId: string;
  /** Last stop of this trip: short trips end before the line's terminus (Vale das Flores, Lousã, Corvo). */
  destination: string;
  /** Scheduled time, HH:mm. */
  time: string;
  /** Minutes from now: to the expected time when delayed (004 A-10). */
  inMinutes: number;
  /** Service day the trip belongs to (YYYY-MM-DD): yesterday's for a trip after midnight. */
  serviceDate: string;
  /** How full the trip is (feature 008); absent when unknown. */
  level?: OccupancyLevel;
  /** What disruptions change on the trip (feature 004); absent when nothing does. */
  marks?: TripMarks;
};

export type DeparturesAnswer = {
  stopId: string;
  serviceDay: ServiceDayType;
  departures: Departure[];
  /** The effects of disruptions could not be known (004 FR-019). */
  changesUnknown: boolean;
};

export type DayEffects = { today: Effects | null; yesterday: Effects | null };

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/**
 * The next departures from a stop. `today` are the timetables of today's service day; `yesterday` those of
 * the day before, whose trips after midnight (day offset 1) still run this morning. A trip that ends at the
 * stop is an arrival, not a departure, and is left out.
 *
 * Disruptions (004 A-10, A-12): a delayed departure stays, and is ordered, by its expected time; a cancelled or not
 * served one by the scheduled time. The list ends at the last of `limit` not cancelled; those cancelled in between
 * do not count.
 */
export function nextDepartures(
  stopId: string,
  now: LocalMoment,
  today: LineTimetable[],
  yesterday: LineTimetable[],
  limit = 6,
  effects: DayEffects = { today: null, yesterday: null },
): Departure[] {
  const found: (Departure & { at: number })[] = [];
  const collect = (timetables: LineTimetable[], dayShift: number, ofDay: Effects | null) => {
    for (const timetable of timetables) {
      for (const trip of timetable.trips) {
        const index = trip.stops.findIndex((stop) => stop.stopId === stopId);
        if (index < 0 || index === trip.stops.length - 1) continue;
        const stop = trip.stops[index];
        const marks = tripMarks(ofDay, trip.tripId);
        const at = minutesOf(stop.scheduledTime) + (stop.dayOffset + dayShift) * 1440 + (delayAt(marks, stopId) ?? 0);
        if (at < now.minutes) continue;
        found.push({
          serviceDate: dayShift === 0 ? now.date : previousDate(now.date),
          lineId: timetable.lineId,
          designation: timetable.designation,
          directionId: timetable.directionId,
          tripId: trip.tripId,
          destination: trip.stops[trip.stops.length - 1].name,
          time: stop.scheduledTime,
          inMinutes: at - now.minutes,
          ...(marks && { marks }),
          at,
        });
      }
    }
  };
  collect(today, 0, effects.today);
  collect(yesterday, -1, effects.yesterday);
  found.sort((a, b) => a.at - b.at || a.lineId.localeCompare(b.lineId));
  const running = found.filter((departure) => !departure.marks?.cancelled);
  const last = running[limit - 1];
  const listed = last ? found.slice(0, found.indexOf(last) + 1) : found;
  return listed.map(({ lineId, designation, directionId, tripId, destination, time, inMinutes, serviceDate, marks }) => ({
    lineId,
    designation,
    directionId,
    tripId,
    destination,
    time,
    inMinutes,
    serviceDate,
    ...(marks && { marks }),
  }));
}
