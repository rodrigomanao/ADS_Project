import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AlertIcon, CheckSquareIcon, MapIcon, PeopleIcon, TicketIcon } from "../ui/icons";
import PageIntro from "../ui/PageIntro";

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
  },
  {
    title: "Occupancy",
    text: "Occupancy and available capacity of each scheduled trip.",
    colour: "var(--line-blue)",
    requirement: "RF-13, RF-14 · feature 008",
    icon: <PeopleIcon />,
    href: "/staff/occupancy",
  },
];

/**
 * Landing page of the staff area (plan.md P-12). A task becomes a link when its feature is delivered
 * (occupancy: feature 008; disruptions: feature 004); the others are listed but not linked, so they do not react to the pointer. Access by profile is enforced by
 * `proxy.ts` (T024) and, for every operation, by the services (FR-007). Sign-out is in the header.
 */
export default function StaffPage() {
  return (
    <>
      <PageIntro title="Staff area">Operations tools for the bus network. Each tool opens here when its feature is delivered.</PageIntro>
      <ul className="tiles enter" style={{ ["--i" as string]: 2 }} aria-label="Operations tasks">
        {TASKS.map((task) => (
          <li key={task.title}>
            <article className="glass glass--card tile" style={{ ["--tile-colour" as string]: task.colour }}>
              <span className="tile__icon">{task.icon}</span>
              <h2>{task.href ? <Link className="tile__link" href={task.href}>{task.title}</Link> : task.title}</h2>
              <p>{task.text}</p>
              <div className="tile__meta">
                <span className="badge">{task.href ? "Open" : "Not available yet"}</span>
                <span className="tile__req">{task.requirement}</span>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </>
  );
}
