"use server";

import { cookies } from "next/headers";
import { lisbonNow, serviceDayOf } from "../../../lib/service-day";
import { SESSION_COOKIE, readSession } from "../../../lib/session";
import { listOwnTickets } from "../../../lib/tickets-api";
import { cachedTimetable } from "../../../lib/timetable-cache";
import { validateTicket, type ValidationRequest } from "../../../lib/validations-api";
import type { OfferedTrip, TripsOutcome, ValidationOutcome, Viewer } from "./attempt";

const minutesOf = (time: string, dayOffset: number) => {
  const [hours, minutes] = time.split(":").map(Number);
  return dayOffset * 24 * 60 + hours * 60 + minutes;
};

const departureOf = (trip: { stops: { scheduledTime: string; dayOffset: number }[] }) =>
  minutesOf(trip.stops[0].scheduledTime, trip.stops[0].dayOffset);

/**
 * Today's trips of a line and direction that have not reached their last stop yet, from `core`'s timetable (003). The
 * validator only offers these; `ticketing` checks the choice again (FR-008, C-02).
 */
export async function loadTrips(lineId: string, directionId: string): Promise<TripsOutcome> {
  const now = lisbonNow();
  const timetable = await cachedTimetable(String(lineId), String(directionId), serviceDayOf(now.date));
  if (timetable.kind !== "success") return { kind: "unavailable" };
  const trips: OfferedTrip[] = timetable.data.trips
    .filter((trip) => trip.stops.length > 0)
    .filter((trip) => {
      const last = trip.stops[trip.stops.length - 1];
      return minutesOf(last.scheduledTime, last.dayOffset) >= now.minutes;
    })
    // In departure order; a trip of this service day that leaves after midnight comes last and says so.
    .sort((a, b) => departureOf(a) - departureOf(b))
    .map((trip) => ({
      tripId: trip.tripId,
      departure: `${trip.stops[0].scheduledTime}${trip.stops[0].dayOffset > 0 ? " (after midnight)" : ""}`,
      stops: trip.stops.map((stop) => ({ stopId: stop.stopId, name: stop.name, time: stop.scheduledTime })),
    }));
  return { kind: "trips", serviceDate: now.date, trips };
}

/**
 * Validates one of the signed-in passenger's tickets (007 FR-001 to FR-009). `ticketing` decides everything; this adds
 * the token and translates the answer. The next attempt identifier is created here, as purchase keys are (006 P-09).
 */
export async function validate(request: ValidationRequest): Promise<ValidationOutcome> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !readSession(token)) return { kind: "signed-out" };
  const result = await validateTicket(token, {
    validationRequestId: String(request?.validationRequestId),
    ticketId: String(request?.ticketId),
    lineId: String(request?.lineId),
    directionId: String(request?.directionId),
    tripId: String(request?.tripId),
    stopId: String(request?.stopId),
  });
  switch (result.kind) {
    case "success":
      return { kind: "decided", decision: result.data, nextRequestId: crypto.randomUUID() };
    case "unauthenticated":
    case "forbidden":
      return { kind: "signed-out" };
    case "refused":
      return { kind: "invalid", nextRequestId: crypto.randomUUID() };
    case "unavailable":
      return { kind: "unknown" };
  }
}

/**
 * Who is looking, for the pages that offer a ticket outside the validator (the timetables and the map's stop card):
 * a signed-in passenger gets their active tickets. Without tickets from `ticketing` (unavailable) none are offered,
 * and the timetables still work (FR-013).
 */
export async function loadViewer(): Promise<Viewer> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = token ? readSession(token) : null;
  if (!token || !session) return { kind: "visitor" };
  if (session.profile !== "PASSENGER") return { kind: "staff" };
  const tickets = await listOwnTickets(token);
  if (tickets.kind === "unauthenticated") return { kind: "visitor" };
  return {
    kind: "passenger",
    accountId: session.accountId,
    tickets:
      tickets.kind === "success"
        ? tickets.data
            .filter((ticket) => ticket.status === "ACTIVE")
            .map((ticket) => ({ id: ticket.id, name: ticket.name, expiresAt: ticket.expiresAt, ticketType: ticket.ticketType }))
        : [],
    firstRequestId: crypto.randomUUID(),
  };
}
