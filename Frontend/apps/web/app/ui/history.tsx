import Link from "next/link";
import type { StateChange } from "../../lib/history-api";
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

export type Tab = { id: string; label: string };

/** Tabs as links, so each part is its own request and can fail alone (FR-015). */
export function HistoryTabs({ base, tabs, current }: { base: string; tabs: Tab[]; current: string }) {
  return (
    <nav className="history-tabs" aria-label="History parts">
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          href={`${base}?tab=${tab.id}`}
          className="history-tabs__tab"
          aria-current={tab.id === current ? "page" : undefined}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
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

/** Validation attempts; a refused one is not a use of the ticket (RF-11, C-01). */
export function AttemptTable({
  attempts,
  caption,
  ticketLink,
}: {
  attempts: ValidationDecision[];
  caption: string;
  ticketLink?: (ticketId: string) => string;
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
              <td>{when(attempt.decidedAt)}</td>
              <td>
                {ticketLink ? (
                  <Link href={ticketLink(attempt.ticketId)} title={attempt.ticketId}>
                    {attempt.ticketId.slice(0, 8)}
                  </Link>
                ) : (
                  <span title={attempt.ticketId}>{attempt.ticketId.slice(0, 8)}</span>
                )}
                {attempt.ticketType && <span className="validations__muted"> {TICKET_TYPE[attempt.ticketType]}</span>}
              </td>
              <td>{attempt.lineId}</td>
              <td>{attempt.tripId}</td>
              <td>{attempt.stopId}</td>
              <td>
                {attempt.result === "ACCEPTED" ? (
                  <strong>Accepted</strong>
                ) : (
                  <>
                    <strong>Refused</strong>
                    <span className="validations__muted">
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
