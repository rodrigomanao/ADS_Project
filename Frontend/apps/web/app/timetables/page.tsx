import { cookies } from "next/headers";
import { getLineStops } from "../../lib/core-api";
import { SESSION_COOKIE, readSession } from "../../lib/session";
import { listOwnTickets } from "../../lib/tickets-api";
import { cachedLines } from "../../lib/timetable-cache";
import PageIntro from "../ui/PageIntro";
import { JourneyPlanner, type PlannerLine, type PlannerStop, type QuickTrip, type Viewer } from "./JourneyPlanner";

export const dynamic = "force-dynamic";

const COLOURS = ["var(--line-red)", "var(--line-blue)", "var(--line-green)"];

type Props = { searchParams: Promise<{ from?: string; to?: string; stop?: string }> };

/**
 * Timetables as a journey planner (feature 003, RF-03, RF-04): choose where you start, where you go and when;
 * the page lists the trips, direct or with one change, from the official Metro Mondego times held by `core`.
 * Opened from the stop card of the map ("See all timetables"), which passes the stop as the origin.
 */
export default async function TimetablesPage({ searchParams }: Props) {
  const [params, lines, viewer] = await Promise.all([searchParams, cachedLines(), viewerOf()]);

  let stops: PlannerStop[] = [];
  let planned: PlannerLine[] = [];
  let quick: QuickTrip[] = [];
  if (lines.kind === "success") {
    planned = lines.data.map((line, index) => ({ lineId: line.lineId, designation: line.designation, colour: COLOURS[index] ?? "var(--ink)" }));
    const byId = new Map<string, PlannerStop>();
    await Promise.all(
      lines.data.flatMap((line) =>
        line.directions.map(async (direction) => {
          const result = await getLineStops(line.lineId, direction.directionId);
          if (result.kind !== "success") return;
          for (const stop of result.data.stops) {
            const entry = byId.get(stop.stopId) ?? { stopId: stop.stopId, name: stop.name, lineIds: [] };
            if (!entry.lineIds.includes(line.lineId)) entry.lineIds.push(line.lineId);
            byId.set(stop.stopId, entry);
          }
        }),
      ),
    );
    stops = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, "pt"));
    stops.forEach((stop) => stop.lineIds.sort());
    // Quick trips: each line from one end to the other, in both directions.
    const idOf = (name: string) => stops.find((stop) => stop.name === name)?.stopId;
    quick = lines.data.flatMap((line) =>
      line.directions.flatMap((direction) => {
        const from = idOf(direction.originLabel);
        const to = idOf(direction.destinationLabel);
        return from && to ? [{ from, to, lineId: line.lineId }] : [];
      }),
    );
  }
  const known = (stopId?: string) => (stopId && stops.some((stop) => stop.stopId === stopId) ? stopId : null);

  return (
    <div className="timetables">
      {stops.length > 1 ? (
        <JourneyPlanner
          intro={<PageIntro title="Timetables">Where you start, where you go and when: direct trips and trips with one change.</PageIntro>}
          lines={planned}
          stops={stops}
          quick={quick}
          initialFrom={known(params.from ?? params.stop)}
          initialTo={known(params.to)}
          viewer={viewer}
        />
      ) : (
        <>
          <PageIntro title="Timetables" />
          <p className="timetables__state" role="alert">
            {lines.kind === "unavailable" ? "Timetables are temporarily unavailable." : "No timetables are available."}
          </p>
        </>
      )}
    </div>
  );
}

/**
 * Who is looking (007): a signed-in passenger gets their active tickets, to use one on a trip of today; without
 * tickets from `ticketing` (unavailable) the planner offers none, and the timetables still work (FR-013).
 */
async function viewerOf(): Promise<Viewer> {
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
            .map((ticket) => ({ id: ticket.id, name: ticket.name, expiresAt: ticket.expiresAt }))
        : [],
    firstRequestId: crypto.randomUUID(),
  };
}
