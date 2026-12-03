import { NextResponse } from "next/server";
import { getDisruptionEffects } from "../../../../lib/disruptions-api";
import { lisbonNow, serviceDayOf } from "../../../../lib/service-day";
import { cachedLines, cachedTimetable } from "../../../../lib/timetable-cache";

export const dynamic = "force-dynamic";

/** One disruption with an effect today, as the home page shows it: what, where, until when. No staff data. */
export type ServiceNotice = {
  disruptionId: string;
  type: string;
  periodStart: string;
  periodEnd: string;
  notice: string | null;
  /** Lines with a trip or a stop affected; empty when only stops of every line are. */
  lineIds: string[];
  /** Stops not served because of it, now. */
  stopIds: string[];
  /** Trips of today it cancels or delays. */
  cancelledTrips: number;
  delayedTrips: number;
  /** The largest delay of a trip, in minutes. */
  delayMinutes: number | null;
};

/** A stop not served at this moment: by one line, or by every line (`lineId` null), until a time. */
export type ClosedStop = { stopId: string; lineId: string | null; until: string };

const SEVERITY: Record<string, number> = { STOP: 0, CANCELLATION: 1, DIVERSION: 2, DELAY: 3 };

export type NoticesAnswer = { serviceDate: string; notices: ServiceNotice[]; closed: ClosedStop[] };

/**
 * Today's service notices for the home page (feature 004, FR-017): every disruption with an effect today that has not
 * ended yet, joined
 * with today's timetables to name the lines it touches, and the stops not served now, for the map. Public, never
 * cached. 503 when `core` cannot say, so the page says so instead of showing "good service".
 */
export async function GET() {
  const now = lisbonNow();
  const [effects, lines] = await Promise.all([getDisruptionEffects(now.date), cachedLines()]);
  if (!effects) return NextResponse.json({ message: "Service notices are temporarily unavailable." }, { status: 503 });

  // Which line runs each of today's trips, to name the lines of a disruption from the trips it affects.
  const lineOfTrip = new Map<string, string>();
  if (lines.kind === "success" && effects.trips.length > 0) {
    const pairs = lines.data.flatMap((line) => line.directions.map((direction) => ({ line, direction })));
    const timetables = await Promise.all(
      pairs.map(({ line, direction }) => cachedTimetable(line.lineId, direction.directionId, serviceDayOf(now.date))),
    );
    timetables.forEach((timetable, i) => {
      if (timetable.kind === "success") timetable.data.trips.forEach((trip) => lineOfTrip.set(trip.tripId, pairs[i].line.lineId));
    });
  }

  // Only what still matters today: disruptions that have not ended yet (running now or still to come).
  const nowInstant = Date.now();
  const current = effects.disruptions.filter((disruption) => Date.parse(disruption.periodEnd) > nowInstant);
  const notices = current.map((disruption): ServiceNotice => {
    const trips = effects.trips.filter((trip) => trip.disruptionIds.includes(disruption.disruptionId));
    const stops = effects.stops.filter((stop) => stop.disruptionIds.includes(disruption.disruptionId));
    const lineIds = new Set<string>();
    // A stop closed for every line names no line; otherwise the lines come from its trips and its stops.
    if (disruption.type !== "STOP") {
      trips.forEach((trip) => {
        const line = lineOfTrip.get(trip.tripId);
        if (line) lineIds.add(line);
      });
    }
    stops.forEach((stop) => {
      if (stop.lineId) lineIds.add(stop.lineId);
    });
    // Trip effects add up every disruption, so their stops not served are used only for a diversion of trips
    // (it has no stop effects of its own), without the stops that other disruptions close.
    const closedByOthers = new Set(
      effects.stops.filter((stop) => !stop.disruptionIds.includes(disruption.disruptionId)).map((stop) => stop.stopId),
    );
    const stopIds =
      stops.length > 0 || disruption.type !== "DIVERSION"
        ? stops.map((stop) => stop.stopId)
        : trips.flatMap((trip) => trip.notServedStopIds).filter((stopId) => !closedByOthers.has(stopId));
    // core already applies precedence on each trip (a cancelled trip has no delay), but the trip keeps the ids of
    // every matching disruption: each notice counts only the effect of its own type.
    const delays =
      disruption.type === "DELAY"
        ? trips.filter((trip) => !trip.cancelled && trip.delayMinutes !== null).map((trip) => trip.delayMinutes as number)
        : [];
    return {
      disruptionId: disruption.disruptionId,
      type: disruption.type,
      periodStart: disruption.periodStart,
      periodEnd: disruption.periodEnd,
      notice: disruption.notice,
      lineIds: [...lineIds].sort(),
      stopIds: [...new Set(stopIds)],
      cancelledTrips: disruption.type === "CANCELLATION" ? trips.filter((trip) => trip.cancelled).length : 0,
      delayedTrips: delays.length,
      delayMinutes: delays.length > 0 ? Math.max(...delays) : null,
    };
  });

  // A notice with nothing left for passengers to see (for example a delay whose trips a cancellation replaced) is
  // left out, rather than shown as a vague "trips run late".
  const visible = notices.filter(
    (notice) => notice.cancelledTrips > 0 || notice.delayedTrips > 0 || notice.stopIds.length > 0,
  );

  const answer: NoticesAnswer = {
    serviceDate: now.date,
    // What stops service first (a closed stop, a cancellation, a diversion), then delays; earliest first in each.
    notices: visible.sort(
      (a, b) => (SEVERITY[a.type] ?? 9) - (SEVERITY[b.type] ?? 9) || a.periodStart.localeCompare(b.periodStart),
    ),
    closed: effects.stops.map(({ stopId, lineId, until }) => ({ stopId, lineId, until })),
  };
  return NextResponse.json(answer, { headers: { "Cache-Control": "no-store" } });
}
