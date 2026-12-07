import { NextResponse } from "next/server";
import { isServiceDayType } from "../../../lib/core-api";
import { tripMarks } from "../../../lib/disruption-effects";
import { getDisruptionEffects } from "../../../lib/disruptions-api";
import { planJourneys, planJourneysBefore, type Journey, type PlanTimetable } from "../../../lib/journeys";
import { lisbonNow, serviceDayOf } from "../../../lib/service-day";
import { getOccupancyLevels } from "../../../lib/ticketing-api";
import { cachedLines, cachedTimetable } from "../../../lib/timetable-cache";

export const dynamic = "force-dynamic";

const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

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
  const from = params.get("from");
  const to = params.get("to");
  const day = params.get("day");
  // `before` (the page before a page): HH:mm up to 47:59, as a trip after midnight still belongs to the service day.
  const before = params.get("before");
  const after = params.get("after") ?? "";
  const beforeOk = before !== null && /^([0-3]\d|4[0-7]):[0-5]\d$/.test(before);
  if (!from || !to || !isServiceDayType(day) || !(beforeOk || /^([01]\d|2[0-3]):[0-5]\d$/.test(after))) {
    return NextResponse.json({ message: "Origin, destination, service day and time (HH:mm) are required." }, { status: 400 });
  }
  const lines = await cachedLines();
  if (lines.kind !== "success") {
    return NextResponse.json({ message: "Timetables are temporarily unavailable." }, { status: lines.kind === "unavailable" ? 503 : 502 });
  }
  const pairs = lines.data.flatMap((line) => line.directions.map((direction) => ({ line, direction })));
  const today = lisbonNow().date;
  const ofToday = serviceDayOf(today) === day;
  const [results, effects] = await Promise.all([
    Promise.all(pairs.map(({ line, direction }) => cachedTimetable(line.lineId, direction.directionId, day))),
    ofToday ? getDisruptionEffects(today) : null,
  ]);
  const failed = results.find((result) => result.kind !== "success" && result.kind !== "not-found");
  if (failed) {
    return NextResponse.json({ message: "Timetables are temporarily unavailable." }, { status: failed.kind === "unavailable" ? 503 : 502 });
  }
  const timetables = results.flatMap((result, i): PlanTimetable[] =>
    result.kind === "success" ? [{ ...result.data, designation: pairs[i].line.designation }] : [],
  );
  const clock = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
  let journeys = beforeOk ? planJourneysBefore(timetables, from, to, clock(before)) : planJourneys(timetables, from, to, clock(after));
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
  // Asked for the page before: `after` is where that page starts, so the planner can ask for it as any other page.
  const startsAt = beforeOk ? (journeys[0] ? hhmm(Math.min(23 * 60 + 59, journeys[0].departs)) : "") : after;
  const answer: JourneysAnswer = { from, to, serviceDay: day, after: startsAt, journeys, changesUnknown: ofToday && !effects };
  return NextResponse.json(answer, { headers: { "Cache-Control": "no-store" } });
}
