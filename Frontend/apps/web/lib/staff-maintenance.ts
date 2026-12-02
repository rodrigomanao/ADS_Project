// Feature 003 US3 (T022): helpers for the staff network and timetable maintenance pages.
// The timetable editor is a grid: one row per trip, one column per stop of the direction, in order. An empty
// cell means the trip does not stop there. Times after midnight are detected, so staff only type clock times.

import type { ApiError, ServiceResponse } from "./session";
import type { LineStop, TimetableData } from "./core-api";

export type TripStopTime = { stopId: string; scheduledTime: string; dayOffset: number };
export type TripInput = { stops: TripStopTime[] };

/** One row of the grid; `startsNextDay` keeps trips that begin after midnight of the service day. */
export type GridTrip = { times: string[]; startsNextDay?: boolean };

export type ParsedTrips = { kind: "ok"; trips: TripInput[] } | { kind: "error"; message: string };

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const HALF_DAY = 12 * 60;

function minutes(time: string): number {
  const [hours, mins] = time.split(":").map(Number);
  return hours * 60 + mins;
}

/**
 * Turns the grid into trips for `core`. Within a trip a time earlier than the one before is read as the next day
 * only when it goes back by more than 12 hours (for example 23:50 then 00:10); a smaller step back is a mistake.
 */
export function tripsFromGrid(grid: GridTrip[], stops: LineStop[]): ParsedTrips {
  const trips: TripInput[] = [];
  for (let row = 0; row < grid.length; row++) {
    const where = `Trip ${row + 1}`;
    const times = grid[row].times;
    if (times.length !== stops.length) {
      return { kind: "error", message: `${where} does not match the stops of this direction. Reload the page.` };
    }
    let dayOffset = grid[row].startsNextDay ? 1 : 0;
    let previous: number | null = null;
    const tripStops: TripStopTime[] = [];
    for (let column = 0; column < stops.length; column++) {
      const value = times[column].trim();
      if (!value) continue;
      if (!TIME.test(value)) return { kind: "error", message: `${where}: "${value}" at ${stops[column].name} is not a time.` };
      const current = minutes(value);
      if (previous !== null && current < previous) {
        if (previous - current <= HALF_DAY) {
          return { kind: "error", message: `${where}: ${stops[column].name} (${value}) is earlier than the stop before it.` };
        }
        dayOffset++;
      }
      previous = current;
      tripStops.push({ stopId: stops[column].stopId, scheduledTime: value, dayOffset });
    }
    if (tripStops.length === 0) continue;
    trips.push({ stops: tripStops });
  }
  return { kind: "ok", trips };
}

/** A published timetable as grid rows, so staff start from the version in effect. */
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

/** A copy of a trip `shift` minutes later, wrapping past midnight. */
export function shiftTrip(trip: GridTrip, shift: number): GridTrip {
  return {
    times: trip.times.map((time) => {
      if (!TIME.test(time)) return "";
      const total = (((minutes(time) + shift) % (24 * 60)) + 24 * 60) % (24 * 60);
      return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
    }),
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
