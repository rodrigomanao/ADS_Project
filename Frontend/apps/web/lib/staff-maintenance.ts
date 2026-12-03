// Feature 003 US3 (T022): helpers for the staff network and timetable maintenance pages.
// The timetable editor is a grid: one column per trip, one row per stop of the direction, in order (D-2). An
// empty cell means the trip does not stop there. Times after midnight are detected, so staff only type clock times.

import type { ApiError, ServiceResponse } from "./session";
import type { LineStop, TimetableData } from "./core-api";

export type TripStopTime = { stopId: string; scheduledTime: string; dayOffset: number };
export type TripInput = { stops: TripStopTime[] };

/**
 * One trip of the grid: its times by stop of the direction (empty: the trip does not stop there). `tripId` is set
 * for a trip of the version in effect, so the preview can tell changed trips from new ones; `startsNextDay` keeps
 * trips that begin after midnight of the service day.
 */
export type GridTrip = { tripId?: string; times: string[]; startsNextDay?: boolean };

export type ParsedTrips = { kind: "ok"; trips: TripInput[] } | { kind: "error"; message: string };

/** The check of one cell: an error to show in it, or the day it falls on (0 the service day, 1 the next). */
export type CellCheck = { error?: string; dayOffset?: number };

const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const HALF_DAY = 12 * 60;
const DAY = 24 * 60;

function minutes(time: string): number {
  const [hours, mins] = time.split(":").map(Number);
  return hours * 60 + mins;
}

function clock(total: number): string {
  const inDay = ((total % DAY) + DAY) % DAY;
  return `${String(Math.floor(inDay / 60)).padStart(2, "0")}:${String(inDay % 60).padStart(2, "0")}`;
}

/** "7:05" → "07:05"; null when the value is not a time. */
export function normaliseTime(value: string): string | null {
  const trimmed = value.trim();
  return TIME.test(trimmed) ? clock(minutes(trimmed)) : null;
}

/**
 * Checks one trip's cells in stop order (D-2, FR-004). A time earlier than the stop before it is read as the next
 * day only when it goes back by more than 12 hours (23:50 then 00:10); a smaller step back is an error in that cell.
 */
export function checkTrip(times: string[], stopNames: string[], startsNextDay = false): CellCheck[] {
  let dayOffset = startsNextDay ? 1 : 0;
  let previous: { at: number; name: string; time: string } | null = null;
  return times.map((raw, column) => {
    if (!raw.trim()) return {};
    const time = normaliseTime(raw);
    if (!time) return { error: "Not a time (HH:MM)" };
    const at = minutes(time);
    if (previous && at < previous.at) {
      if (previous.at - at <= HALF_DAY) return { error: `Earlier than ${previous.name} (${previous.time})` };
      dayOffset++;
    }
    previous = { at, name: stopNames[column], time };
    return { dayOffset };
  });
}

/**
 * Every cell of the grid checked; `valid` when no cell has an error. The trips also go in the order they leave
 * (2026-12-03, @hramos08): a trip that leaves its first stop before the trip on its left leaves its own first stop
 * is an error in its first cell, as `core` lists the trips by that time.
 */
export function checkGrid(grid: GridTrip[], stops: LineStop[]): { valid: boolean; trips: CellCheck[][] } {
  const names = stops.map((stop) => stop.name);
  const trips = grid.map((trip) => checkTrip(trip.times, names, trip.startsNextDay));
  let before: { at: number; row: number; time: string } | null = null;
  trips.forEach((cells, row) => {
    const column = grid[row].times.findIndex((time) => time.trim());
    if (column < 0 || cells[column].error) return;
    const time = normaliseTime(grid[row].times[column])!;
    const at = (cells[column].dayOffset ?? 0) * DAY + minutes(time);
    if (before && at < before.at) {
      cells[column] = { ...cells[column], error: `Leaves before trip ${before.row + 1} (${before.time})` };
      return;
    }
    before = { at, row, time };
  });
  return { valid: trips.every((cells) => cells.every((cell) => !cell.error)), trips };
}

/**
 * The trip after staff changed the time of one stop from `before` to the time now in `column` (2026-12-03,
 * @hramos08): every later stop of the trip moves by the same minutes, later or earlier. Unchanged when either time
 * is not a time; a change of more than 12 hours is read across midnight.
 */
export function retimeFollowing(trip: GridTrip, column: number, before: string): GridTrip {
  const from = normaliseTime(before);
  const to = normaliseTime(trip.times[column] ?? "");
  if (!from || !to || from === to) return trip;
  let delta = minutes(to) - minutes(from);
  if (delta > HALF_DAY) delta -= DAY;
  if (delta < -HALF_DAY) delta += DAY;
  const old = minutesOfTrip({ ...trip, times: trip.times.map((time, at) => (at === column ? from : time)) });
  if (old[column] === null) return trip;
  const base = old[column]! + delta;
  const times = trip.times.map((time, at) => (at > column && old[at] !== null ? clock(old[at]! + delta) : time));
  // A first stop moved before midnight, or past it, changes the day the trip starts on.
  const first = trip.times.findIndex((time) => time.trim());
  if (first === column && trip.startsNextDay && base < DAY) return { ...trip, times, startsNextDay: false };
  if (first === column && !trip.startsNextDay && base >= DAY) return { ...trip, times, startsNextDay: true };
  return { ...trip, times };
}

/** Turns the grid into trips for `core`; the first error found is returned as a message. */
export function tripsFromGrid(grid: GridTrip[], stops: LineStop[]): ParsedTrips {
  const trips: TripInput[] = [];
  const names = stops.map((stop) => stop.name);
  for (let row = 0; row < grid.length; row++) {
    const where = `Trip ${row + 1}`;
    const times = grid[row].times;
    if (times.length !== stops.length) {
      return { kind: "error", message: `${where} does not match the stops of this direction. Reload the page.` };
    }
    const cells = checkTrip(times, names, grid[row].startsNextDay);
    const tripStops: TripStopTime[] = [];
    for (let column = 0; column < stops.length; column++) {
      const cell = cells[column];
      const value = times[column].trim();
      if (cell.error) {
        return {
          kind: "error",
          message: cell.error.startsWith("Not a time")
            ? `${where}: "${value}" at ${stops[column].name} is not a time.`
            : `${where}: ${stops[column].name} (${value}) is earlier than the stop before it.`,
        };
      }
      if (cell.dayOffset === undefined) continue;
      tripStops.push({ stopId: stops[column].stopId, scheduledTime: normaliseTime(value)!, dayOffset: cell.dayOffset });
    }
    if (tripStops.length === 0) continue;
    trips.push({ stops: tripStops });
  }
  return { kind: "ok", trips };
}

/** A published timetable as grid trips, so staff start from the version in effect. */
export function gridFromTimetable(timetable: TimetableData, stops: LineStop[]): GridTrip[] {
  return timetable.trips.map((trip) => {
    const times = stops.map(() => "");
    let next = 0;
    for (const stopTime of trip.stops) {
      while (next < stops.length && stops[next].stopId !== stopTime.stopId) next++;
      if (next === stops.length) break;
      times[next] = stopTime.scheduledTime;
      next++;
    }
    return trip.stops[0]?.dayOffset ? { times, startsNextDay: true } : { times };
  });
}

/** The trip `shift` minutes later (or earlier), crossing midnight with the next-day flag (FR-003, FR-004). */
export function shiftTrip(trip: GridTrip, shift: number): GridTrip {
  const cells = checkTrip(trip.times, trip.times.map(() => ""), trip.startsNextDay);
  let first: number | null = null;
  const times = trip.times.map((raw, column) => {
    const time = normaliseTime(raw);
    if (!time || cells[column].error) return "";
    const total = (cells[column].dayOffset ?? 0) * DAY + minutes(time) + shift;
    if (first === null) first = total;
    return clock(total);
  });
  const shifted: GridTrip = trip.tripId ? { tripId: trip.tripId, times } : { times };
  if (first !== null && first >= DAY) shifted.startsNextDay = true;
  return shifted;
}

/**
 * Shifts trip `row` by `shift` minutes, and with it the trips it now reaches (2026-12-03, @hramos08): moved later, each
 * following trip that would leave at the same time or before it (at the first stop both serve) moves by the same
 * minutes, and so on until a trip is far enough ahead; moved earlier, the same for the trips before it. So the trips
 * keep their order and the ones in the way keep their gap. Trips that serve no stop in common stop the chain.
 */
export function shiftTrips(trips: GridTrip[], row: number, shift: number): GridTrip[] {
  if (!trips[row] || shift === 0) return trips;
  const next = [...trips];
  next[row] = shiftTrip(trips[row], shift);
  return pushOn(next, row, shift);
}

/**
 * A copy of trip `row`, `shift` minutes later, right after it (FR-003); and, as with a shift, the trips that the copy
 * reaches or passes move by the same minutes, so the copy does not leave at or after the trip behind it
 * (2026-12-03, @hramos08). A copy earlier (negative minutes) goes before the trip and pushes the earlier ones.
 */
export function copyTrips(trips: GridTrip[], row: number, shift: number): GridTrip[] {
  if (!trips[row]) return trips;
  const copy = copyTrip(trips[row], shift);
  if (shift < 0) {
    const next = [...trips.slice(0, row), copy, ...trips.slice(row)];
    return pushOn(next, row, shift);
  }
  const next = [...trips.slice(0, row + 1), copy, ...trips.slice(row + 1)];
  return shift === 0 ? next : pushOn(next, row + 1, shift);
}

/** From the trip at `row`, already in place, moves each next trip (in the direction of `shift`) that it reaches. */
function pushOn(next: GridTrip[], row: number, shift: number): GridTrip[] {
  const step = shift > 0 ? 1 : -1;
  for (let index = row + step; index >= 0 && index < next.length; index += step) {
    const moved = minutesOfTrip(next[index - step]);
    const other = minutesOfTrip(next[index]);
    const common = moved.findIndex((value, column) => value !== null && other[column] !== null);
    if (common < 0) break;
    const reached = shift > 0 ? other[common]! <= moved[common]! : other[common]! >= moved[common]!;
    if (!reached) break;
    next[index] = shiftTrip(next[index], shift);
  }
  return next;
}

/** A new trip copied from `trip`, `shift` minutes later (FR-003). */
export function copyTrip(trip: GridTrip, shift: number): GridTrip {
  const { times, startsNextDay } = shiftTrip(trip, shift);
  return startsNextDay ? { times, startsNextDay } : { times };
}

/** Each cell of a trip in minutes from the start of its service day; null for an empty or wrong cell. */
function minutesOfTrip(trip: GridTrip): (number | null)[] {
  const cells = checkTrip(trip.times, trip.times.map(() => ""), trip.startsNextDay);
  return trip.times.map((raw, column) => {
    const time = normaliseTime(raw);
    return time && !cells[column].error ? (cells[column].dayOffset ?? 0) * DAY + minutes(time) : null;
  });
}

/**
 * A new trip with times that follow the others (2026-12-03, @hramos08): the last trip again, as far after it as the
 * last two trips are apart at the first stop they both serve. With one trip, or no gap between the last two, it is
 * `fallback` minutes after the last trip; with no trip, it is empty.
 */
export function nextTrip(trips: GridTrip[], fallback: number, columns: number): GridTrip {
  const last = trips[trips.length - 1];
  if (!last) return { times: Array.from({ length: columns }, () => "") };
  const before = trips[trips.length - 2];
  let gap = fallback;
  if (before) {
    const earlier = minutesOfTrip(before);
    const later = minutesOfTrip(last);
    const common = earlier.findIndex((value, column) => value !== null && later[column] !== null);
    if (common >= 0 && later[common]! - earlier[common]! > 0) gap = later[common]! - earlier[common]!;
  }
  return copyTrip(last, gap);
}

/**
 * A new trip that leaves at `departure` (HH:MM), placed among the trips in time order (2026-12-03, @hramos08): it has
 * the running times and the stops of the last trip before it that serves the most stops (the whole line, where a
 * trip runs it), or of the first such trip when it leaves before all of them; so a new trip reaches every stop,
 * including stops added in trial mode, even when the trip just before it is a short one. A small hour after the
 * evening's last trip is read as the next day. Null for a wrong time.
 */
export function tripAt(trips: GridTrip[], departure: string, columns: number): { index: number; trip: GridTrip } | null {
  const time = normaliseTime(departure);
  if (!time) return null;
  let at = minutes(time);
  const cellsOf = trips.map(minutesOfTrip);
  const starts = cellsOf.map((cells) => {
    const column = cells.findIndex((value) => value !== null);
    return column < 0 ? null : cells[column]!;
  });
  const served = cellsOf.map((cells) => cells.filter((value) => value !== null).length);
  const most = Math.max(0, ...served);
  const known = starts.filter((start): start is number => start !== null);
  if (known.length === 0) {
    return { index: trips.length, trip: { times: Array.from({ length: columns }, (_, column) => (column === 0 ? time : "")) } };
  }
  const earliest = Math.min(...known);
  const latest = Math.max(...known);
  if (at < earliest && at + DAY - latest < earliest - at) at += DAY;
  const full = (index: number) => starts[index] !== null && served[index] === most;
  let template = -1;
  starts.forEach((start, index) => {
    if (full(index) && start! <= at && (template < 0 || start! >= starts[template]!)) template = index;
  });
  if (template < 0) {
    starts.forEach((start, index) => {
      if (full(index) && (template < 0 || start! < starts[template]!)) template = index;
    });
  }
  const after = starts.findIndex((start) => start !== null && start > at);
  return { index: after < 0 ? trips.length : after, trip: copyTrip(trips[template], at - starts[template]!) };
}

/** Trips added, removed and changed against the version in effect, for the preview (FR-005). */
export function compareTimetables(
  before: GridTrip[],
  after: GridTrip[],
  stops: LineStop[],
): { added: string[]; removed: string[]; changed: string[] } {
  const describe = (trip: GridTrip) => {
    const column = trip.times.findIndex((time) => time.trim());
    return column < 0 ? "Trip without times" : `Starts ${normaliseTime(trip.times[column]) ?? trip.times[column]} at ${stops[column].name}`;
  };
  const kept = new Set(after.map((trip) => trip.tripId).filter(Boolean));
  const original = new Map(before.filter((trip) => trip.tripId).map((trip) => [trip.tripId, trip]));
  const changed: string[] = [];
  for (const trip of after) {
    const previous = trip.tripId ? original.get(trip.tripId) : undefined;
    if (!previous) continue;
    const differences = stops.flatMap((stop, column) => {
      const from = normaliseTime(previous.times[column] ?? "") ?? "";
      const to = normaliseTime(trip.times[column] ?? "") ?? trip.times[column]?.trim() ?? "";
      return from === to ? [] : [`${stop.name} ${from || "(none)"} → ${to || "(none)"}`];
    });
    if (differences.length) changed.push(`${describe(previous)}: ${differences.join(", ")}`);
  }
  return {
    added: after.filter((trip) => !trip.tripId || !original.has(trip.tripId)).map(describe),
    removed: before.filter((trip) => trip.tripId && !kept.has(trip.tripId)).map(describe),
    changed,
  };
}

/** The message shown for a refused save. `core`'s messages are fixed per error code, so they are safe to show. */
export function refusalMessage(response: ServiceResponse<unknown>): string {
  const body = response.body as ApiError | undefined;
  if (response.status === 403) return "This operation is not allowed for your profile.";
  if (response.status >= 500) return "The network service is temporarily unavailable. Try again in a moment.";
  if (body && typeof body.message === "string" && typeof body.code === "string") {
    const fields = body.fieldErrors?.map((entry) => `${entry.field}: ${entry.message}`).join("; ");
    return fields ? `${body.message} (${fields})` : body.message;
  }
  return "The change could not be saved. Please try again.";
}

/** The day after `date` (YYYY-MM-DD), the earliest date a timetable change may start (Q-06). */
export function nextDay(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}
