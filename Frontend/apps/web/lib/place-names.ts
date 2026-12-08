import type { NetworkLine } from "./core-api";
import { serviceDayOf } from "./service-day";
import { cachedLineStops, cachedLines, cachedTimetable } from "./timetable-cache";

/**
 * Names of the lines, stops and trips a history page shows (feature 011, found on the development deployment on
 * 2026-12-08: the tables showed `line-1`, `stop-portagem` and `mm-2026-…`). Read from `core`'s network and timetables
 * through the web's cache; a name that cannot be found is left out, and the page then shows the identifier, so a
 * history still works when `core` does not answer.
 */
export type PlaceNames = {
  lines: NetworkLine[];
  stops: ReadonlyMap<string, string>;
  /** A trip as "10:05 República → Serpins": its first scheduled time, first stop and last stop. */
  trips: ReadonlyMap<string, string>;
};

/** A trip to name: its line, its service day and, when known, its direction. */
export type TripRef = { lineId: string; tripId: string; serviceDate: string; directionId?: string | null };

export const NO_NAMES: PlaceNames = { lines: [], stops: new Map(), trips: new Map() };

async function settle<T>(work: () => Promise<T>): Promise<T | null> {
  try {
    return await work();
  } catch {
    return null;
  }
}

export async function placeNames(trips: TripRef[] = []): Promise<PlaceNames> {
  const lines = await settle(cachedLines);
  if (!lines || lines.kind !== "success") return NO_NAMES;

  const stops = new Map<string, string>();
  const directions = lines.data.flatMap((line) => line.directions.map((direction) => [line.lineId, direction.directionId]));
  const stopLists = await Promise.all(directions.map(([lineId, directionId]) => settle(() => cachedLineStops(lineId, directionId))));
  for (const list of stopLists) {
    if (list?.kind === "success") for (const stop of list.data.stops) stops.set(stop.stopId, stop.name);
  }

  // One timetable per line, direction and kind of day; a trip without a direction is looked for in each direction.
  const wanted = new Map<string, [string, string, ReturnType<typeof serviceDayOf>]>();
  for (const trip of trips) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trip.serviceDate)) continue;
    const line = lines.data.find((candidate) => candidate.lineId === trip.lineId);
    const dayType = serviceDayOf(trip.serviceDate);
    const ids = trip.directionId ? [trip.directionId] : (line?.directions.map((direction) => direction.directionId) ?? []);
    for (const directionId of ids) wanted.set(`${trip.lineId}|${directionId}|${dayType}`, [trip.lineId, directionId, dayType]);
  }
  const timetables = await Promise.all(
    [...wanted.values()].map(([lineId, directionId, dayType]) => settle(() => cachedTimetable(lineId, directionId, dayType))),
  );
  const tripNames = new Map<string, string>();
  for (const timetable of timetables) {
    if (timetable?.kind !== "success") continue;
    for (const trip of timetable.data.trips) {
      const first = trip.stops[0];
      const last = trip.stops[trip.stops.length - 1];
      if (first && last) tripNames.set(trip.tripId, `${first.scheduledTime} ${first.name} → ${last.name}`);
      for (const stop of trip.stops) if (!stops.has(stop.stopId)) stops.set(stop.stopId, stop.name);
    }
  }
  return { lines: lines.data, stops, trips: tripNames };
}
