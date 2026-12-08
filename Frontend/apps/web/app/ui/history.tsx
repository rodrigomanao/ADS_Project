import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { StateChange } from "../../lib/history-api";
import type { PlaceNames } from "../../lib/place-names";
import { REASON_TEXT, type ValidationDecision } from "../../lib/validations-api";

// Pieces shared by the staff history and the passenger's "my history" (feature 011). Server components; every text
// from a service is rendered as text.

export const STATUS = { ACTIVE: "Active", USED: "Used", EXPIRED: "Expired" } as const;
export const TICKET_TYPE = { SINGLE: "Single ticket", PASS_24H: "24-hour pass" } as const;

const DATE_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Lisbon",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const DAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", day: "numeric", month: "short", year: "numeric" });

/** An instant in Portugal's local time. */
export function when(instant: string): string {
  return DATE_TIME.format(new Date(instant));
}

/** A service day, which has no hour. */
export function day(date: string): string {
  return DAY.format(new Date(`${date}T12:00:00Z`));
}

/** `date` moved by whole days (YYYY-MM-DD). */
export function addDays(date: string, days: number): string {
  const moved = new Date(`${date}T12:00:00Z`);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}

export function isDay(value: string | undefined): value is string {
  return value !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export { HistoryTabs, type Tab } from "./HistoryTabs";

/** A line shown by its name with its network colour (line 1 red, line 2 blue, line 3 green), or by its id. */
export type LineNames = { lineId: string; designation: string }[];
const LINE_COLOURS = ["var(--line-red)", "var(--line-blue)", "var(--line-green)"];

export function LineChip({ lineId, lines }: { lineId: string; lines?: LineNames }) {
  const index = lines?.findIndex((line) => line.lineId === lineId) ?? -1;
  return (
    <span
      className="line-chip"
      title={lineId}
      style={
        {
          "--chip": index >= 0 ? LINE_COLOURS[index % LINE_COLOURS.length] : "var(--ink-muted)",
        } as CSSProperties
      }
    >
      {index >= 0 ? lines![index].designation : lineId}
    </span>
  );
}

/** The totals of a list of attempts, with a bar split between accepted and refused. */
export function AttemptTotals({
  accepted,
  refused,
  children,
}: {
  accepted: number;
  refused: number;
  children?: ReactNode;
}) {
  const all = accepted + refused;
  return (
    <div className="attempt-totals">
      <p className="validations__totals" role="status">
        <span className="stat" data-kind="accepted">
          <strong key={accepted} data-count={accepted}>
            {accepted}
          </strong>{" "}
          accepted
        </span>
        <span className="stat" data-kind="refused">
          <strong key={refused} data-count={refused}>
            {refused}
          </strong>{" "}
          refused
        </span>
        {children}
      </p>
      {all > 0 && (
        <span className="totals-bar" aria-hidden="true">
          <span className="totals-bar__part" data-kind="accepted" style={{ flexGrow: accepted }} />
          <span className="totals-bar__part" data-kind="refused" style={{ flexGrow: refused }} />
        </span>
      )}
    </div>
  );
}

/** Every change of a ticket's state, oldest first; EXPIRED is computed from the expiry time (research H-06). */
export function StateChanges({ changes }: { changes: StateChange[] }) {
  return (
    <ol className="history-states">
      {changes.map((change) => (
        <li key={`${change.status}-${change.at}`} data-status={change.status}>
          <strong>{STATUS[change.status]}</strong> <span className="validations__muted">{when(change.at)}</span>
          {change.derived && <span className="validations__muted"> (from the expiry time)</span>}
        </li>
      ))}
    </ol>
  );
}

/** A stop or trip by its name, with the identifier as its title; the identifier alone when the name is not known. */
export function Place({ id, name }: { id: string; name?: string }) {
  return name ? <span title={id}>{name}</span> : <span className="attempt__id">{id}</span>;
}

/** Validation attempts; a refused one is not a use of the ticket (RF-11, C-01). */
export function AttemptTable({
  attempts,
  caption,
  ticketLink,
  names,
}: {
  attempts: ValidationDecision[];
  caption: string;
  ticketLink?: (ticketId: string) => string;
  names?: PlaceNames;
}) {
  if (attempts.length === 0) return <p role="status">No validation attempts.</p>;
  return (
    <div className="validations__table-wrap">
      <table className="validations__table">
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">When</th>
            <th scope="col">Ticket</th>
            <th scope="col">Line</th>
            <th scope="col">Trip</th>
            <th scope="col">Stop</th>
            <th scope="col">Result</th>
          </tr>
        </thead>
        <tbody>
          {attempts.map((attempt) => (
            <tr key={attempt.id} data-result={attempt.result}>
              <td className="attempt__when">{when(attempt.decidedAt)}</td>
              <td className="attempt__ticket">
                {ticketLink ? (
                  <Link className="ticket-code" href={ticketLink(attempt.ticketId)} title={attempt.ticketId}>
                    {attempt.ticketId.slice(0, 8)}
                  </Link>
                ) : (
                  <span className="ticket-code" title={attempt.ticketId}>
                    {attempt.ticketId.slice(0, 8)}
                  </span>
                )}
                {attempt.ticketType && <span className="validations__muted"> {TICKET_TYPE[attempt.ticketType]}</span>}
              </td>
              <td>
                <LineChip lineId={attempt.lineId} lines={names?.lines} />
              </td>
              <td className="attempt__place">
                <Place id={attempt.tripId} name={names?.trips.get(attempt.tripId)} />
              </td>
              <td className="attempt__place">
                <Place id={attempt.stopId} name={names?.stops.get(attempt.stopId)} />
              </td>
              <td className="attempt__result">
                {attempt.result === "ACCEPTED" ? (
                  <strong className="result-chip">Accepted</strong>
                ) : (
                  <>
                    <strong className="result-chip">Refused</strong>
                    <span className="validations__muted attempt__reason">
                      {" "}
                      {attempt.reason ? REASON_TEXT[attempt.reason] : ""} Not a use of the ticket.
                    </span>
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Shown in place of a part whose service did not answer (FR-015). */
export function Unavailable({ what }: { what: string }) {
  return (
    <p role="alert" className="notice notice--error">
      {what} {what.endsWith("s") ? "are" : "is"} temporarily unavailable. The other parts of the history still work.
    </p>
  );
}
