import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, readSession } from "../../../../lib/session";
import { serviceDayOf } from "../../../../lib/service-day";
import { cachedLines, cachedTimetable } from "../../../../lib/timetable-cache";

export const dynamic = "force-dynamic";

export type TripChoice = {
  tripId: string;
  /** HH:mm at the first stop. */
  departure: string;
  origin: string;
  destination: string;
  stops: { stopId: string; name: string }[];
};

export type TripChoices = { lineId: string; serviceDate: string; trips: TripChoice[] };

function isDate(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value);
}

/**
 * Trips of a line on a service day, both directions, for the disruption form (feature 004, P-09).
 * GET ?lineId=line-1&serviceDate=2026-12-03. Staff only; `core` still judges the trip that is sent.
 */
export async function GET(request: Request) {
  const session = readSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) return NextResponse.json({ message: "Sign in to perform this operation." }, { status: 401 });
  if (session.profile !== "STAFF") {
    return NextResponse.json({ message: "This operation is not allowed for your profile." }, { status: 403 });
  }
  const params = new URL(request.url).searchParams;
  const lineId = params.get("lineId");
  const serviceDate = params.get("serviceDate");
  if (!lineId || !isDate(serviceDate)) {
    return NextResponse.json({ message: "A line and a date (YYYY-MM-DD) are required." }, { status: 400 });
  }

  const unavailable = () => NextResponse.json({ message: "Timetables are temporarily unavailable." }, { status: 503 });
  const lines = await cachedLines();
  if (lines.kind !== "success") return unavailable();
  const line = lines.data.find((item) => item.lineId === lineId);
  if (!line) return NextResponse.json({ message: "Unknown line." }, { status: 404 });

  const timetables = await Promise.all(
    line.directions.map((direction) => cachedTimetable(lineId, direction.directionId, serviceDayOf(serviceDate))),
  );
  const trips: (TripChoice & { order: string })[] = [];
  for (const timetable of timetables) {
    if (timetable.kind !== "success") return unavailable();
    for (const { tripId, stops } of timetable.data.trips) {
      if (stops.length === 0) continue;
      trips.push({
        order: `${stops[0].dayOffset} ${stops[0].scheduledTime}`,
        tripId,
        departure: stops[0].scheduledTime,
        origin: stops[0].name,
        destination: stops[stops.length - 1].name,
        stops: stops.map(({ stopId, name }) => ({ stopId, name })),
      });
    }
  }
  trips.sort((a, b) => a.order.localeCompare(b.order));
  const answer: TripChoices = {
    lineId,
    serviceDate,
    trips: trips.map(({ tripId, departure, origin, destination, stops }) => ({ tripId, departure, origin, destination, stops })),
  };
  return NextResponse.json(answer, { headers: { "Cache-Control": "no-store" } });
}
