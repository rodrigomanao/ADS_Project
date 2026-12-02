import { NextResponse } from "next/server";
import type { ServiceDayType } from "../../../lib/core-api";
import { nextDepartures, type DeparturesAnswer, type LineTimetable } from "../../../lib/departures";
import { lisbonNow, previousDate, serviceDayOf } from "../../../lib/service-day";
import { getOccupancyLevels } from "../../../lib/ticketing-api";
import { cachedLines, cachedTimetable } from "../../../lib/timetable-cache";

export const dynamic = "force-dynamic";

/**
 * The next three departures from a stop, at the local time of Portugal, for the stop card of the home page map.
 * GET ?stopId=stop-coimbra-b. 200 `DeparturesAnswer`; 400 without a stop; 503 when `core` is unavailable;
 * 502 when it answers something unexpected. Each departure carries its occupancy level when `ticketing` answers
 * (feature 008, FR-011); without it the departures are answered as before (FR-012).
 */
export async function GET(request: Request) {
  const stopId = new URL(request.url).searchParams.get("stopId");
  if (!stopId) return NextResponse.json({ message: "A stop is required." }, { status: 400 });

  const lines = await cachedLines();
  if (lines.kind !== "success") {
    return NextResponse.json({ message: "Timetables are temporarily unavailable." }, { status: lines.kind === "unavailable" ? 503 : 502 });
  }
  const now = lisbonNow();
  const load = async (serviceDay: ServiceDayType) => {
    const pairs = lines.data.flatMap((line) => line.directions.map((direction) => ({ line, direction })));
    const results = await Promise.all(pairs.map(({ line, direction }) => cachedTimetable(line.lineId, direction.directionId, serviceDay)));
    const failed = results.find((result) => result.kind !== "success" && result.kind !== "not-found");
    if (failed) return failed.kind;
    return results.flatMap((result, i): LineTimetable[] =>
      result.kind === "success" ? [{ ...result.data, designation: pairs[i].line.designation }] : [],
    );
  };
  const serviceDay = serviceDayOf(now.date);
  const [today, yesterday] = await Promise.all([load(serviceDay), load(serviceDayOf(previousDate(now.date)))]);
  if (typeof today === "string" || typeof yesterday === "string") {
    const kind = typeof today === "string" ? today : yesterday;
    return NextResponse.json({ message: "Timetables are temporarily unavailable." }, { status: kind === "unavailable" ? 503 : 502 });
  }
  const departures = nextDepartures(stopId, now, today, yesterday as LineTimetable[], 3);
  const dates = [...new Set(departures.map((departure) => departure.serviceDate))];
  const levels = await Promise.all(
    dates.map((date) => getOccupancyLevels(date, departures.filter((d) => d.serviceDate === date).map((d) => d.tripId))),
  );
  const withLevels = departures.map((departure) => {
    const level = levels[dates.indexOf(departure.serviceDate)]?.get(departure.tripId);
    return level ? { ...departure, level } : departure;
  });
  const answer: DeparturesAnswer = { stopId, serviceDay, departures: withLevels };
  return NextResponse.json(answer, { headers: { "Cache-Control": "no-store" } });
}
