import { NextResponse } from "next/server";
import { isServiceDayType } from "../../../lib/core-api";
import { planJourneys, type Journey, type PlanTimetable } from "../../../lib/journeys";
import { cachedLines, cachedTimetable } from "../../../lib/timetable-cache";

export const dynamic = "force-dynamic";

export type JourneysAnswer = { from: string; to: string; serviceDay: string; after: string; journeys: Journey[] };

/**
 * Journeys between two stops on a service day, leaving at or after a time, from the official timetables in
 * `core` (feature 003, RF-03, RF-04). GET ?from=stop-coimbra-b&to=stop-serpins&day=WEEKDAY&after=08:30.
 * 200 `JourneysAnswer`; 400 for a missing or invalid parameter; 503/502 as the other network routes.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const from = params.get("from");
  const to = params.get("to");
  const day = params.get("day");
  const after = params.get("after") ?? "";
  if (!from || !to || !isServiceDayType(day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(after)) {
    return NextResponse.json({ message: "Origin, destination, service day and time (HH:mm) are required." }, { status: 400 });
  }
  const lines = await cachedLines();
  if (lines.kind !== "success") {
    return NextResponse.json({ message: "Timetables are temporarily unavailable." }, { status: lines.kind === "unavailable" ? 503 : 502 });
  }
  const pairs = lines.data.flatMap((line) => line.directions.map((direction) => ({ line, direction })));
  const results = await Promise.all(pairs.map(({ line, direction }) => cachedTimetable(line.lineId, direction.directionId, day)));
  const failed = results.find((result) => result.kind !== "success" && result.kind !== "not-found");
  if (failed) {
    return NextResponse.json({ message: "Timetables are temporarily unavailable." }, { status: failed.kind === "unavailable" ? 503 : 502 });
  }
  const timetables = results.flatMap((result, i): PlanTimetable[] =>
    result.kind === "success" ? [{ ...result.data, designation: pairs[i].line.designation }] : [],
  );
  const minutes = Number(after.slice(0, 2)) * 60 + Number(after.slice(3, 5));
  const answer: JourneysAnswer = { from, to, serviceDay: day, after, journeys: planJourneys(timetables, from, to, minutes) };
  return NextResponse.json(answer, { headers: { "Cache-Control": "no-store" } });
}
