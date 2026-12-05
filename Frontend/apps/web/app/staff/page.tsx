import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { SESSION_COOKIE, signedInUser } from "../../lib/session";
import SignOutButton from "../SignOutButton";
import { lisbonNow } from "../../lib/service-day";
import { getOccupancyCounts } from "../../lib/ticketing-api";
import { listAllTypes } from "../../lib/tickets-api";
import { cachedLines } from "../../lib/timetable-cache";
import { AlertIcon, ArrowRightIcon, CalendarIcon, CheckSquareIcon, MapIcon, PeopleIcon, TicketIcon } from "../ui/icons";
import PageIntro from "../ui/PageIntro";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Staff area — MetroIsJustABus",
};

type Task = { title: string; text: string; colour: string; icon: ReactNode; requirement: string; href?: string };

/** The operations tasks every staff member may perform (Q-05). Each one is delivered by its own feature. */
const TASKS: Task[] = [
  {
    title: "Network and timetables",
    text: "Lines, ordered stops, timetables and scheduled trips.",
    colour: "var(--line-blue)",
    requirement: "RF-18 · feature 003",
    icon: <MapIcon />,
    href: "/staff/timetables",
  },
  {
    title: "Disruptions",
    text: "Register delays, cancellations and diversions, and close them.",
    colour: "var(--line-red)",
    requirement: "RF-05, RF-19 · feature 004",
    icon: <AlertIcon />,
    href: "/staff/disruptions",
  },
  {
    title: "Ticket types",
    text: "Prices, validity and conditions of use of each ticket type.",
    colour: "var(--accent)",
    requirement: "RF-08, RF-18 · feature 006",
    icon: <TicketIcon />,
    href: "/staff/ticket-types",
  },
  {
    title: "Validation activity",
    text: "Ticket usage and the record of successful validations.",
    colour: "var(--line-green)",
    requirement: "RF-12 · feature 007",
    icon: <CheckSquareIcon />,
    href: "/staff/validations",
  },
  {
    title: "Occupancy",
    text: "Occupancy and available capacity of each scheduled trip.",
    colour: "var(--line-blue)",
    requirement: "RF-13, RF-14 · feature 008",
    icon: <PeopleIcon />,
    href: "/staff/occupancy",
  },
  {
    title: "History",
    text: "Validations, tickets, disruptions, timetables and notifications over time.",
    colour: "var(--accent)",
    requirement: "RF-21, RNF-07 · feature 011",
    icon: <CalendarIcon />,
    href: "/staff/history",
  },
];

/** A short live fact for a delivered tool, or nothing when its service does not answer (it never blocks the page). */
async function liveFacts(token: string | undefined): Promise<Record<string, string>> {
  if (!token) return {};
  const today = lisbonNow().date;
  const [types, lines] = await Promise.all([listAllTypes(token), cachedLines()]);
  const facts: Record<string, string> = {};
  if (types.kind === "success") {
    const onSale = types.data.filter((type) => type.onSale).length;
    facts["Ticket types"] = `${types.data.length} ${types.data.length === 1 ? "type" : "types"}, ${onSale} on sale`;
  }
  if (lines.kind === "success") {
    const pairs = lines.data.flatMap((line) => line.directions.map((direction) => [line.lineId, direction.directionId]));
    const counts = await Promise.all(pairs.map(([line, direction]) => getOccupancyCounts(token, today, line, direction)));
    if (counts.length > 0 && counts.every((count) => count.kind === "success")) {
      const trips = counts.flatMap((count) => (count.kind === "success" ? count.data.trips : []));
      const boardings = trips.reduce((sum, trip) => sum + trip.boardings, 0);
      facts.Occupancy =
        boardings === 0
          ? "No boardings yet today"
          : `${boardings} ${boardings === 1 ? "boarding" : "boardings"} today on ${trips.length} ${trips.length === 1 ? "trip" : "trips"}`;
    }
  }
  return facts;
}

/**
 * Landing page of the staff area (plan.md P-12). The delivered tools come first, as large links with a live fact
 * from their service; the tools still to come are listed below, quietly, with the feature that delivers each.
 * Access by profile is enforced by `proxy.ts` (T024) and, for every operation, by the services (FR-007).
 */
export default async function StaffPage() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const [facts, user] = await Promise.all([
    liveFacts(token).catch(() => ({}) as Record<string, string>),
    signedInUser(),
  ]);
  const ready = TASKS.filter((task) => task.href);
  const coming = TASKS.filter((task) => !task.href);

  return (
    <>
      <PageIntro title="Staff area">
        {user?.name ? `Hello, ${user.name}. ` : ""}Operations tools for the bus network.
      </PageIntro>
      {/* Staff have no profile page: signing out lives here, in their own area, not in the header. */}
      <div className="staff-signout enter" style={{ "--i": 1 } as CSSProperties}>
        <span>Signed in as staff{user?.name ? ` (${user.name})` : ""}</span>
        <SignOutButton className="btn btn--outline" />
      </div>

      <section className="staff-section enter" style={{ "--i": 2 } as CSSProperties} aria-labelledby="staff-tools">
        <h2 id="staff-tools" className="staff-section__title">
          Tools
        </h2>
        <ul className="staff-tools">
          {ready.map((task) => (
            <li key={task.title}>
              <article className="staff-tool" style={{ "--tile-colour": task.colour } as CSSProperties}>
                <div className="staff-tool__top">
                  <span className="staff-tool__icon">{task.icon}</span>
                  <span className="staff-tool__arrow" aria-hidden="true">
                    <ArrowRightIcon />
                  </span>
                </div>
                <h3 className="staff-tool__title">
                  <Link className="staff-tool__link" href={task.href as string}>
                    {task.title}
                  </Link>
                </h3>
                <p className="staff-tool__text">{task.text}</p>
                <div className="staff-tool__foot">
                  {facts[task.title] ? (
                    <span className="staff-tool__fact">{facts[task.title]}</span>
                  ) : (
                    <span className="staff-tool__fact staff-tool__fact--quiet">Open the tool</span>
                  )}
                  <span className="staff-tool__req">{task.requirement}</span>
                </div>
              </article>
            </li>
          ))}
        </ul>
      </section>

      <section className="staff-section enter" style={{ "--i": 3 } as CSSProperties} aria-labelledby="staff-coming">
        <h2 id="staff-coming" className="staff-section__title">
          On the way
        </h2>
        <ul className="glass glass--card staff-coming">
          {coming.map((task) => (
            <li key={task.title} className="staff-coming__row" style={{ "--tile-colour": task.colour } as CSSProperties}>
              <span className="staff-coming__icon">{task.icon}</span>
              <span className="staff-coming__main">
                <span className="staff-coming__title">{task.title}</span>
                <span className="staff-coming__text">{task.text}</span>
              </span>
              <span className="staff-coming__req">{task.requirement}</span>
              <span className="staff-coming__badge">Not available yet</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
