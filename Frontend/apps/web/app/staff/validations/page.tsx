import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { lisbonNow } from "../../../lib/service-day";
import { EXPIRED_SESSION_PATH, SESSION_COOKIE, readSession } from "../../../lib/session";
import { cachedLines } from "../../../lib/timetable-cache";
import {
  REASON_TEXT,
  getTicketUsage,
  listValidationActivity,
  type ValidationDecision,
  type ValidationResult,
} from "../../../lib/validations-api";
import PageIntro from "../../ui/PageIntro";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Validation activity — MetroIsJustABus",
};

type Props = {
  searchParams: Promise<{ date?: string; line?: string; trip?: string; result?: string; ticket?: string }>;
};

const TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Lisbon",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
const DATE_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Lisbon",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const STATUS = { ACTIVE: "Active", USED: "Used", EXPIRED: "Expired" } as const;
const TYPE = { SINGLE: "Single ticket", PASS_24H: "24-hour pass" } as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isResult(value: string | undefined): value is ValidationResult {
  return value === "ACCEPTED" || value === "REFUSED";
}

function Attempts({ attempts, caption }: { attempts: ValidationDecision[]; caption: string }) {
  if (attempts.length === 0) return <p role="status">No validation attempts.</p>;
  return (
    <div className="validations__table-wrap">
      <table className="validations__table">
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Time</th>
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
              <td>{TIME.format(new Date(attempt.decidedAt))}</td>
              <td>
                <Link href={`/staff/validations?ticket=${attempt.ticketId}`} title={attempt.ticketId}>
                  {attempt.ticketId.slice(0, 8)}
                </Link>
                {attempt.ticketType && <span className="validations__muted"> {TYPE[attempt.ticketType]}</span>}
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
                    <span className="validations__muted"> {attempt.reason ? REASON_TEXT[attempt.reason] : ""}</span>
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

/**
 * Ticket usage and validation activity for staff (007 US3; RF-12, FR-011, FR-012): the attempts of a service day with
 * their totals, filtered by line, trip and result, and the look-up of one ticket. No passenger data is shown (A-04).
 * Guarded by `proxy.ts` and by `ticketing`.
 */
export default async function StaffValidationsPage({ searchParams }: Props) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !readSession(token)) redirect(EXPIRED_SESSION_PATH);
  const params = await searchParams;
  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : lisbonNow().date;
  const line = params.line?.trim() || undefined;
  const trip = params.trip?.trim() || undefined;
  const result = isResult(params.result) ? params.result : undefined;
  const ticketId = params.ticket?.trim() || undefined;

  const [activity, lines, usage] = await Promise.all([
    listValidationActivity(token, { serviceDate: date, lineId: line, tripId: trip, result }),
    cachedLines(),
    ticketId && UUID.test(ticketId) ? getTicketUsage(token, ticketId) : Promise.resolve(null),
  ]);
  if (activity.kind === "unauthenticated" || usage?.kind === "unauthenticated") redirect(EXPIRED_SESSION_PATH);

  return (
    <>
      <PageIntro title="Validation activity">Every validation attempt of a day, accepted or refused.</PageIntro>
      <p className="occupancy-back">
        <Link href="/staff">Staff area</Link>
      </p>

      <section className="glass glass--card validations" aria-labelledby="ticket-lookup">
        <h2 id="ticket-lookup" className="validations__title">
          Look up a ticket
        </h2>
        <form className="validations__filters" action="/staff/validations" method="get">
          <input type="hidden" name="date" value={date} />
          <div className="field">
            <label htmlFor="lookup-ticket">Ticket identifier</label>
            <input
              id="lookup-ticket"
              name="ticket"
              className="input input--plain"
              defaultValue={ticketId ?? ""}
              placeholder="3c5e7a9b-2d4f-4a6c-8e0b-1d3f5a7c9e2b"
            />
          </div>
          <button type="submit" className="btn btn--outline">
            Look up
          </button>
        </form>
        {ticketId && !UUID.test(ticketId) ? (
          <p role="alert" className="notice notice--error">
            This is not a ticket identifier.
          </p>
        ) : usage?.kind === "refused" ? (
          <p role="alert" className="notice notice--error">
            No ticket has this identifier.
          </p>
        ) : usage && usage.kind !== "success" ? (
          <p role="alert" className="notice notice--error">
            Tickets are temporarily unavailable.
          </p>
        ) : usage?.kind === "success" ? (
          <div className="validations__ticket">
            <dl className="validations__facts">
              <div>
                <dt>Type</dt>
                <dd>{TYPE[usage.data.ticketType]}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>{STATUS[usage.data.status]}</dd>
              </div>
              <div>
                <dt>Bought</dt>
                <dd>{DATE_TIME.format(new Date(usage.data.purchasedAt))}</dd>
              </div>
              {usage.data.expiresAt && (
                <div>
                  <dt>Expires</dt>
                  <dd>{DATE_TIME.format(new Date(usage.data.expiresAt))}</dd>
                </div>
              )}
            </dl>
            <Attempts attempts={usage.data.attempts} caption="Validation attempts of the ticket, oldest first" />
          </div>
        ) : null}
      </section>

      <section className="glass glass--card validations" aria-labelledby="day-activity">
        <h2 id="day-activity" className="validations__title">
          Activity of a day
        </h2>
        <form className="validations__filters" action="/staff/validations" method="get">
          <div className="field">
            <label htmlFor="activity-date">Service day</label>
            <input id="activity-date" name="date" type="date" className="input input--plain" defaultValue={date} />
          </div>
          <div className="field">
            <label htmlFor="activity-line">Line</label>
            <select id="activity-line" name="line" className="input input--plain" defaultValue={line ?? ""}>
              <option value="">All lines</option>
              {lines.kind === "success" &&
                lines.data.map((item) => (
                  <option key={item.lineId} value={item.lineId}>
                    {item.designation}
                  </option>
                ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="activity-trip">Trip</label>
            <input id="activity-trip" name="trip" className="input input--plain" defaultValue={trip ?? ""} />
          </div>
          <div className="field">
            <label htmlFor="activity-result">Result</label>
            <select id="activity-result" name="result" className="input input--plain" defaultValue={result ?? ""}>
              <option value="">Accepted and refused</option>
              <option value="ACCEPTED">Accepted</option>
              <option value="REFUSED">Refused</option>
            </select>
          </div>
          <button type="submit" className="btn btn--primary">
            Show
          </button>
        </form>
        {activity.kind !== "success" ? (
          <p role="alert" className="notice notice--error">
            Validation activity is temporarily unavailable. Please try again in a moment.
          </p>
        ) : (
          <>
            <p className="validations__totals" role="status">
              <span>
                <strong>{activity.data.accepted}</strong> accepted
              </span>
              <span>
                <strong>{activity.data.refused}</strong> refused
              </span>
              {activity.data.truncated && <span>Showing the newest 500.</span>}
            </p>
            <Attempts attempts={activity.data.attempts} caption={`Validation attempts of ${date}, newest first`} />
          </>
        )}
      </section>
    </>
  );
}
