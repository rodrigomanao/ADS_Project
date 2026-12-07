import type { TripMarks } from "./disruption-effects";
import type { TimetableData } from "./core-api";
import type { OccupancyLevel } from "./ticketing-api";

/** A timetable of one line and direction, with the line it belongs to. */
export type PlanTimetable = TimetableData & { designation: string };

export type LegStop = { stopId: string; name: string; time: string };

export type Leg = {
  lineId: string;
  designation: string;
  directionId: string;
  tripId: string;
  /** Last stop of the trip (short trips end before the line's terminus). */
  destination: string;
  /** The stops travelled, boarding stop first and alighting stop last. */
  stops: LegStop[];
  /** How full the trip is (feature 008); only for today's service day, absent when unknown. */
  level?: OccupancyLevel;
  /** What disruptions change on the trip today (feature 004); absent when nothing does. */
  marks?: TripMarks;
};

export type Journey = {
  legs: Leg[];
  /** HH:mm at the first stop and at the last. */
  departure: string;
  arrival: string;
  /** Minutes after the service day's midnight. */
  departs: number;
  arrives: number;
  minutes: number;
  changes: number;
};

/** Time needed to change from one bus to another at the same stop. Assumption (2026-12-01). */
export const MIN_CHANGE = 2;

type Call = { trip: TimetableData["trips"][number]; timetable: PlanTimetable; index: number; at: number };

const minutesOf = (time: string, dayOffset: number) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) + dayOffset * 1440;

function leg(from: Call, toIndex: number): Leg {
  const stops = from.trip.stops.slice(from.index, toIndex + 1);
  return {
    lineId: from.timetable.lineId,
    designation: from.timetable.designation,
    directionId: from.timetable.directionId,
    tripId: from.trip.tripId,
    destination: from.trip.stops[from.trip.stops.length - 1].name,
    stops: stops.map((stop) => ({ stopId: stop.stopId, name: stop.name, time: stop.scheduledTime })),
  };
}

function journey(legs: Leg[], departs: number, arrives: number): Journey {
  return {
    legs,
    departure: legs[0].stops[0].time,
    arrival: legs[legs.length - 1].stops[legs[legs.length - 1].stops.length - 1].time,
    departs,
    arrives,
    minutes: arrives - departs,
    changes: legs.length - 1,
  };
}

/**
 * Journeys from one stop to another on one service day, leaving at or after `after` (minutes after midnight):
 * direct trips and trips with one change of bus. Only useful journeys are kept: none that leaves earlier and
 * arrives later than another, nor a change when a direct trip leaves no earlier and arrives no later. Sorted
 * by departure; at most `limit`.
 */
/**
 * The `limit` journeys that leave before `before` (minutes after midnight), in departure order: the page before a
 * page that starts at `before`, so going back is the same step as going forward (2026-12-04, @rodrigomanao: with
 * trips more than an hour apart, "Earlier" used to show the same page again). The useful-journey rule only drops a
 * journey that leaves earlier than a better one, so these are exactly the first `limit` journeys from the first of
 * them.
 */
export function planJourneysBefore(timetables: PlanTimetable[], fromId: string, toId: string, before: number, limit = 5): Journey[] {
  const earlier = planJourneys(timetables, fromId, toId, 0, Number.POSITIVE_INFINITY).filter((journey) => journey.departs < before);
  return earlier.slice(Math.max(0, earlier.length - limit));
}

export function planJourneys(timetables: PlanTimetable[], fromId: string, toId: string, after: number, limit = 5): Journey[] {
  if (fromId === toId) return [];
  // Every stop call of every trip, by stop.
  const calls = new Map<string, Call[]>();
  for (const timetable of timetables) {
    for (const trip of timetable.trips) {
      trip.stops.forEach((stop, index) => {
        const call = { trip, timetable, index, at: minutesOf(stop.scheduledTime, stop.dayOffset) };
        const list = calls.get(stop.stopId);
        if (list) list.push(call);
        else calls.set(stop.stopId, [call]);
      });
    }
  }
  const indexIn = (call: Call, stopId: string) => call.trip.stops.findIndex((stop, i) => i > call.index && stop.stopId === stopId);
  const atIndex = (call: Call, index: number) => minutesOf(call.trip.stops[index].scheduledTime, call.trip.stops[index].dayOffset);

  // Second legs by change stop: calls that later reach the destination, by departure.
  const onwards = new Map<string, { call: Call; arrives: number; toIndex: number }[]>();
  for (const [stopId, list] of calls) {
    if (stopId === fromId || stopId === toId) continue;
    const reaching = list
      .map((call) => ({ call, toIndex: indexIn(call, toId) }))
      .filter(({ toIndex }) => toIndex > 0)
      .map(({ call, toIndex }) => ({ call, toIndex, arrives: atIndex(call, toIndex) }))
      .sort((a, b) => a.call.at - b.call.at);
    if (reaching.length) onwards.set(stopId, reaching);
  }

  const found: Journey[] = [];
  for (const start of calls.get(fromId) ?? []) {
    if (start.at < after || start.index === start.trip.stops.length - 1) continue;
    const toIndex = indexIn(start, toId);
    if (toIndex > 0) {
      found.push(journey([leg(start, toIndex)], start.at, atIndex(start, toIndex)));
      continue;
    }
    // One change: at each later stop of this trip, the onward trip that arrives first.
    for (let i = start.index + 1; i < start.trip.stops.length; i += 1) {
      const options = onwards.get(start.trip.stops[i].stopId);
      if (!options) continue;
      const reached = atIndex(start, i);
      let best: (typeof options)[number] | null = null;
      for (const option of options) {
        if (option.call.at < reached + MIN_CHANGE || option.call.trip === start.trip) continue;
        if (!best || option.arrives < best.arrives) best = option;
        if (option.call.at > reached + 180) break;
      }
      if (best) found.push(journey([leg(start, i), leg(best.call, best.toIndex)], start.at, best.arrives));
    }
  }

  // Keep the useful ones: no other journey leaves at the same time or later and arrives earlier, or the same
  // with fewer changes.
  const useful = found.filter(
    (candidate) =>
      !found.some(
        (other) =>
          other !== candidate &&
          other.departs >= candidate.departs &&
          other.arrives <= candidate.arrives &&
          (other.arrives < candidate.arrives || other.departs > candidate.departs || other.changes < candidate.changes),
      ),
  );
  // Identical times through different change stops: keep one.
  const seen = new Set<string>();
  return useful
    .sort((a, b) => a.departs - b.departs || a.arrives - b.arrives || a.changes - b.changes)
    .filter((item) => {
      const key = `${item.departs}|${item.arrives}|${item.changes}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit);
}
