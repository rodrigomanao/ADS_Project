import { NextResponse } from "next/server";
import { isServiceDayType, type TimetableData } from "../../../lib/core-api";
import { tripMarks } from "../../../lib/disruption-effects";
import { getDisruptionEffects } from "../../../lib/disruptions-api";
import { planJourneys, type Journey, type PlanTimetable } from "../../../lib/journeys";
import { lisbonNow, serviceDayOf } from "../../../lib/service-day";
import { getOccupancyLevels } from "../../../lib/ticketing-api";
import { cachedLines, cachedTimetable } from "../../../lib/timetable-cache";
import { isTrialTimetable } from "../../../lib/trial-timetables";

export const dynamic = "force-dynamic";

export type JourneysAnswer = { from: string; to: string; serviceDay: string; after: string; journeys: Journey[]; changesUnknown: boolean };

/**
 * Journeys between two stops on a service day, leaving at or after a time, from the official timetables in
 * `core` (feature 003, RF-03, RF-04). GET ?from=stop-coimbra-b&to=stop-serpins&day=WEEKDAY&after=08:30.
 * 200 `JourneysAnswer`; 400 for a missing or invalid parameter; 503/502 as the other network routes.
 * When the chosen service day is today's, each leg carries its trip's occupancy level if `ticketing` answers
 * (feature 008, FR-011); the planner works the same without it (FR-012). Disruptions of today mark the legs and change
 * no journey (feature 004, FR-020); when they are unknown, `changesUnknown` says so (FR-019).
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  return answer(params.get("from"), params.get("to"), params.get("day"), params.get("after") ?? "", []);
}

/**
 * The same answer for a staff member's trial changes (2026-12-03, @hramos08): POST `{ from, to, day, after, timetables }`,
 * where `timetables` are the browser's trial timetables (`lib/trial-network.ts`). They replace `core`'s timetable of
 * the same line, direction and service day for this answer only; nothing is kept or saved.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !Array.isArray(body.timetables) || !body.timetables.every(isTrialTimetable)) {
    return NextResponse.json({ message: "Origin, destination, service day, time (HH:mm) and the trial timetables are required." }, { status: 400 });
  }
  const text = (value: unknown) => (typeof value === "string" ? value : null);
  return answer(text(body.from), text(body.to), text(body.day), text(body.after) ?? "", body.timetables);
}

async function answer(from: string | null, to: string | null, day: string | null, after: string, trial: TimetableData[]) {
  if (!from || !to || !isServiceDayType(day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(after)) {
    return NextResponse.json({ message: "Origin, destination, service day and time (HH:mm) are required." }, { status: 400 });
  }
  const replaced = new Map(trial.map((timetable) => [`${timetable.lineId}|${timetable.directionId}|${timetable.serviceDayType}`, timetable]));
  const lines = await cachedLines();
  if (lines.kind !== "success") {
    return NextResponse.json({ message: "Timetables are temporarily unavailable." }, { status: lines.kind === "unavailable" ? 503 : 502 });
  }
  const pairs = lines.data.flatMap((line) => line.directions.map((direction) => ({ line, direction })));
  const today = lisbonNow().date;
  const ofToday = serviceDayOf(today) === day;
  const [results, effects] = await Promise.all([
    Promise.all(
      pairs.map(({ line, direction }) => {
        const own = replaced.get(`${line.lineId}|${direction.directionId}|${day}`);
        return own ? Promise.resolve({ kind: "success" as const, data: own }) : cachedTimetable(line.lineId, direction.directionId, day);
      }),
    ),
    ofToday ? getDisruptionEffects(today) : null,
  ]);
  const failed = results.find((result) => result.kind !== "success" && result.kind !== "not-found");
  if (failed) {
    return NextResponse.json({ message: "Timetables are temporarily unavailable." }, { status: failed.kind === "unavailable" ? 503 : 502 });
  }
  const timetables = results.flatMap((result, i): PlanTimetable[] =>
    result.kind === "success" ? [{ ...result.data, designation: pairs[i].line.designation }] : [],
  );
  const minutes = Number(after.slice(0, 2)) * 60 + Number(after.slice(3, 5));
  let journeys = planJourneys(timetables, from, to, minutes);
  if (ofToday && journeys.length > 0) {
    const levels = await getOccupancyLevels(today, journeys.flatMap((journey) => journey.legs.map((leg) => leg.tripId)));
    if (levels) {
      journeys = journeys.map((journey) => ({
        ...journey,
        legs: journey.legs.map((leg) => {
          const level = levels.get(leg.tripId);
          return level ? { ...leg, level } : leg;
        }),
      }));
    }
  }
  if (effects) {
    journeys = journeys.map((journey) => ({
      ...journey,
      legs: journey.legs.map((leg) => {
        const marks = tripMarks(effects, leg.tripId);
        return marks ? { ...leg, marks } : leg;
      }),
    }));
  }
  const answer: JourneysAnswer = { from, to, serviceDay: day, after, journeys, changesUnknown: ofToday && !effects };
  return NextResponse.json(answer, { headers: { "Cache-Control": "no-store" } });
}
