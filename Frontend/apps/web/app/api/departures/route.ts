import { NextResponse } from "next/server";
import type { ServiceDayType, TimetableData } from "../../../lib/core-api";
import { getDisruptionEffects } from "../../../lib/disruptions-api";
import { nextDepartures, type DeparturesAnswer, type LineTimetable } from "../../../lib/departures";
import { lisbonNow, previousDate, serviceDayOf } from "../../../lib/service-day";
import { getOccupancyLevels } from "../../../lib/ticketing-api";
import { cachedLines, cachedTimetable } from "../../../lib/timetable-cache";

export const dynamic = "force-dynamic";

/**
 * The next three departures from a stop, at the local time of Portugal, for the stop card of the home page map.
 * GET ?stopId=stop-coimbra-b. 200 `DeparturesAnswer`; 400 without a stop; 503 when `core` is unavailable;
 * 502 when it answers something unexpected. Each departure carries its occupancy level when `ticketing` answers
 * (feature 008, FR-011); without it the departures are answered as before (FR-012). Disruptions mark them (feature
 * 004, FR-017); when they are unknown, the schedule is answered with `changesUnknown` (FR-019).
 */
export async function GET(request: Request) {
  const stopId = new URL(request.url).searchParams.get("stopId");
  if (!stopId) return NextResponse.json({ message: "A stop is required." }, { status: 400 });
  return answer(stopId, []);
}

function isTrialTimetable(value: unknown): value is TimetableData {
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

/**
 * The same answer for a staff member's trial changes (2026-12-03, @hramos08): POST `{ stopId, timetables }`, where
 * `timetables` are the browser's recalculated timetables (`lib/trial-network.ts`). They replace `core`'s timetable
 * of the same line, direction and service day for this answer only; nothing is kept or saved.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { stopId?: unknown; timetables?: unknown } | null;
  if (!body || typeof body.stopId !== "string" || !body.stopId || !Array.isArray(body.timetables) || !body.timetables.every(isTrialTimetable)) {
    return NextResponse.json({ message: "A stop and the trial timetables are required." }, { status: 400 });
  }
  return answer(body.stopId, body.timetables);
}

async function answer(stopId: string, trial: TimetableData[]) {
  const replaced = new Map(trial.map((timetable) => [`${timetable.lineId}|${timetable.directionId}|${timetable.serviceDayType}`, timetable]));
  const lines = await cachedLines();
  if (lines.kind !== "success") {
    return NextResponse.json({ message: "Timetables are temporarily unavailable." }, { status: lines.kind === "unavailable" ? 503 : 502 });
  }
  const now = lisbonNow();
  const load = async (serviceDay: ServiceDayType) => {
    const pairs = lines.data.flatMap((line) => line.directions.map((direction) => ({ line, direction })));
    const results = await Promise.all(
      pairs.map(({ line, direction }) => {
        const own = replaced.get(`${line.lineId}|${direction.directionId}|${serviceDay}`);
        return own ? Promise.resolve({ kind: "success" as const, data: own }) : cachedTimetable(line.lineId, direction.directionId, serviceDay);
      }),
    );
    const failed = results.find((result) => result.kind !== "success" && result.kind !== "not-found");
    if (failed) return failed.kind;
    return results.flatMap((result, i): LineTimetable[] =>
      result.kind === "success" ? [{ ...result.data, designation: pairs[i].line.designation }] : [],
    );
  };
  const serviceDay = serviceDayOf(now.date);
  const [today, yesterday, todayEffects, yesterdayEffects] = await Promise.all([
    load(serviceDay),
    load(serviceDayOf(previousDate(now.date))),
    getDisruptionEffects(now.date),
    getDisruptionEffects(previousDate(now.date)),
  ]);
  if (typeof today === "string" || typeof yesterday === "string") {
    const kind = typeof today === "string" ? today : yesterday;
    return NextResponse.json({ message: "Timetables are temporarily unavailable." }, { status: kind === "unavailable" ? 503 : 502 });
  }
  const departures = nextDepartures(stopId, now, today, yesterday as LineTimetable[], 3, {
    today: todayEffects,
    yesterday: yesterdayEffects,
  });
  const dates = [...new Set(departures.map((departure) => departure.serviceDate))];
  const levels = await Promise.all(
    dates.map((date) => getOccupancyLevels(date, departures.filter((d) => d.serviceDate === date).map((d) => d.tripId))),
  );
  const withLevels = departures.map((departure) => {
    const level = levels[dates.indexOf(departure.serviceDate)]?.get(departure.tripId);
    return level ? { ...departure, level } : departure;
  });
  const answer: DeparturesAnswer = { stopId, serviceDay, departures: withLevels, changesUnknown: !todayEffects || !yesterdayEffects };
  return NextResponse.json(answer, { headers: { "Cache-Control": "no-store" } });
}
