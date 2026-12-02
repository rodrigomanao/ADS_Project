import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, readSession } from "../../../../lib/session";
import { lisbonNow, serviceDayOf } from "../../../../lib/service-day";
import { getOccupancyCounts, type OccupancyLevel } from "../../../../lib/ticketing-api";
import { cachedTimetable } from "../../../../lib/timetable-cache";

export const dynamic = "force-dynamic";

/** One scheduled trip with its boardings; trips nobody boarded have 0 (FR-008). */
export type StaffTrip = {
  tripId: string;
  /** HH:mm at the first stop. */
  departure: string;
  origin: string;
  destination: string;
  boardings: number | null;
  capacity: number | null;
  level: OccupancyLevel | null;
};

export type StaffOccupancyAnswer = {
  serviceDate: string;
  lineId: string;
  directionId: string;
  /** "unavailable" when `ticketing` did not answer: the trips are listed without counts (FR-012). */
  occupancy: "available" | "unavailable";
  trips: StaffTrip[];
};

/** Same boundaries as `ticketing` (TD-04), for trips without boardings and when merging. */
function levelOf(boardings: number, capacity: number): OccupancyLevel {
  if (boardings * 100 < 50 * capacity) return "LOW";
  return boardings * 100 > 85 * capacity ? "HIGH" : "MEDIUM";
}

/**
 * Occupancy of every trip of a line and direction on a service day, for the staff page (feature 008, US2).
 * GET ?lineId=line-1&directionId=outbound&serviceDate=2026-12-01 (date optional: today in Portugal).
 * Merges `core`'s timetable (every scheduled trip, in order) with `ticketing`'s counts. Staff only: 401 without
 * a valid session, 403 for a passenger; `ticketing` verifies the token again (FR-007, FR-010).
 */
export async function GET(request: Request) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = readSession(token);
  if (!session || !token) return NextResponse.json({ message: "Sign in to perform this operation." }, { status: 401 });
  if (session.profile !== "STAFF") {
    return NextResponse.json({ message: "This operation is not allowed for your profile." }, { status: 403 });
  }

  const params = new URL(request.url).searchParams;
  const lineId = params.get("lineId");
  const directionId = params.get("directionId");
  const serviceDate = params.get("serviceDate") ?? lisbonNow().date;
  if (!lineId || !directionId || !/^\d{4}-\d{2}-\d{2}$/.test(serviceDate) || Number.isNaN(Date.parse(serviceDate))) {
    return NextResponse.json({ message: "Line, direction and a date (YYYY-MM-DD) are required." }, { status: 400 });
  }

  const [timetable, counts] = await Promise.all([
    cachedTimetable(lineId, directionId, serviceDayOf(serviceDate)),
    getOccupancyCounts(token, serviceDate, lineId, directionId),
  ]);
  if (timetable.kind === "not-found") return NextResponse.json({ message: "Unknown line or direction." }, { status: 404 });
  if (timetable.kind !== "success") {
    return NextResponse.json({ message: "Timetables are temporarily unavailable." }, { status: timetable.kind === "unavailable" ? 503 : 502 });
  }
  if (counts.kind === "unauthenticated") return NextResponse.json({ message: "Your session has ended." }, { status: 401 });
  if (counts.kind === "forbidden") {
    return NextResponse.json({ message: "This operation is not allowed for your profile." }, { status: 403 });
  }

  const counted = counts.kind === "success" ? new Map(counts.data.trips.map((trip) => [trip.tripId, trip])) : null;
  const capacity = counts.kind === "success" ? counts.data.capacity : null;
  const trips = timetable.data.trips.map((trip): StaffTrip => {
    const count = counted?.get(trip.tripId);
    const boardings = counted ? (count?.boardings ?? 0) : null;
    const tripCapacity = count?.capacity ?? capacity;
    return {
      tripId: trip.tripId,
      departure: trip.stops[0]?.scheduledTime ?? "",
      origin: trip.stops[0]?.name ?? "",
      destination: trip.stops[trip.stops.length - 1]?.name ?? "",
      boardings,
      capacity: tripCapacity,
      level: boardings !== null && tripCapacity ? levelOf(boardings, tripCapacity) : null,
    };
  });
  const answer: StaffOccupancyAnswer = {
    serviceDate,
    lineId,
    directionId,
    occupancy: counted ? "available" : "unavailable",
    trips,
  };
  return NextResponse.json(answer, { headers: { "Cache-Control": "no-store" } });
}
