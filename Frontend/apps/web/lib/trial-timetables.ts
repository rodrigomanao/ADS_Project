import type { TimetableData } from "./core-api";

/**
 * Times of the trips when a stop is added or removed in trial mode (2026-12-03, @hramos08). Nothing here is saved;
 * the results are kept in the browser with the trial network (`trial-network.ts`).
 *
 * Adding a stop between two stops: staff give the minutes from the stop before (`toNew`) and to the stop after
 * (`toNext`). In every trip that runs from the one to the other, the new stop is `toNew` after the stop before, and
 * the stop after and all later stops move by `toNew + toNext` minus the minutes the trip took between them.
 * At the first position only `toNext` is given: trips that start at the old first stop leave the new stop that much
 * earlier, and their other times stay. At the last position only `toNew`: trips that end at the old last stop reach
 * the new stop that much later. Times are never invented for trips that do not run past the new stop.
 */
export type Travel = { toNew?: number; toNext?: number };

type StopTime = TimetableData["trips"][number]["stops"][number];

const DAY = 24 * 60;

const absolute = (stop: StopTime) => stop.dayOffset * DAY + Number(stop.scheduledTime.slice(0, 2)) * 60 + Number(stop.scheduledTime.slice(3, 5));

function at(stop: { stopId: string; name: string }, minutes: number): StopTime {
  const clock = minutes % DAY;
  return {
    stopId: stop.stopId,
    name: stop.name,
    scheduledTime: `${String(Math.floor(clock / 60)).padStart(2, "0")}:${String(clock % 60).padStart(2, "0")}`,
    dayOffset: Math.floor(minutes / DAY),
  };
}

const moved = (stop: StopTime, by: number) => (by === 0 ? stop : at(stop, absolute(stop) + by));

export type Inserted = {
  timetable: TimetableData;
  /** Trips that now stop at the new stop. */
  changedTrips: number;
  /** Trips that would have to leave the new stop before the start of their service day; left unchanged. */
  beforeMidnight: string[];
};

/** Adds `stop` between `previous` and `next` (null at the first or last position) in every trip that runs there. */
export function insertStop(
  timetable: TimetableData,
  previous: string | null,
  next: string | null,
  stop: { stopId: string; name: string },
  travel: Travel,
): Inserted {
  let changedTrips = 0;
  const beforeMidnight: string[] = [];
  const trips = timetable.trips.map((trip) => {
    const stops = trip.stops;
    if (previous === null && next !== null) {
      if (stops[0]?.stopId !== next) return trip;
      const minutes = absolute(stops[0]) - (travel.toNext ?? 0);
      if (minutes < 0) {
        beforeMidnight.push(trip.tripId);
        return trip;
      }
      changedTrips += 1;
      return { ...trip, stops: [at(stop, minutes), ...stops] };
    }
    if (next === null && previous !== null) {
      const last = stops[stops.length - 1];
      if (last?.stopId !== previous) return trip;
      changedTrips += 1;
      return { ...trip, stops: [...stops, at(stop, absolute(last) + (travel.toNew ?? 0))] };
    }
    const index = stops.findIndex((item, position) => item.stopId === previous && stops[position + 1]?.stopId === next);
    if (index < 0) return trip;
    const from = absolute(stops[index]);
    const shift = (travel.toNew ?? 0) + (travel.toNext ?? 0) - (absolute(stops[index + 1]) - from);
    changedTrips += 1;
    return {
      ...trip,
      stops: [...stops.slice(0, index + 1), at(stop, from + (travel.toNew ?? 0)), ...stops.slice(index + 1).map((item) => moved(item, shift))],
    };
  });
  return { timetable: { ...timetable, trips }, changedTrips, beforeMidnight };
}

/** The timetable without the times of stops that are no longer served; a trip left with no stop is dropped. */
export function dropStops(timetable: TimetableData, kept: Set<string>): TimetableData {
  return {
    ...timetable,
    trips: timetable.trips
      .map((trip) => ({ ...trip, stops: trip.stops.filter((stop) => kept.has(stop.stopId)) }))
      .filter((trip) => trip.stops.length > 0),
  };
}

/** A timetable as the browser keeps it for the trial network; checked before an API route uses one sent to it. */
export function isTrialTimetable(value: unknown): value is TimetableData {
  if (!value || typeof value !== "object") return false;
  const timetable = value as Record<string, unknown>;
  return (
    typeof timetable.lineId === "string" &&
    typeof timetable.directionId === "string" &&
    typeof timetable.serviceDayType === "string" &&
    Array.isArray(timetable.trips) &&
    timetable.trips.every(
      (trip) =>
        trip &&
        typeof trip.tripId === "string" &&
        Array.isArray(trip.stops) &&
        trip.stops.every(
          (stop: Record<string, unknown>) =>
            stop &&
            typeof stop.stopId === "string" &&
            typeof stop.name === "string" &&
            typeof stop.scheduledTime === "string" &&
            /^\d{2}:\d{2}/.test(stop.scheduledTime) &&
            Number.isInteger(stop.dayOffset),
        ),
    )
  );
}
