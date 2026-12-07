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
import { FormChoice, FormDate } from "../../ui/FormFields";
import { AttemptTotals, LineChip, type LineNames } from "../../ui/history";
import PageIntro from "../../ui/PageIntro";
import { StaffMotion } from "../../ui/StaffMotion";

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

function Attempts({
  attempts,
  caption,
  lines,
}: {
  attempts: ValidationDecision[];
  caption: string;
  lines?: LineNames;
}) {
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
              <td className="attempt__when">{TIME.format(new Date(attempt.decidedAt))}</td>
              <td className="attempt__ticket">
                <Link
                  className="ticket-code"
                  href={`/staff/validations?ticket=${attempt.ticketId}`}
                  title={attempt.ticketId}
                >
                  {attempt.ticketId.slice(0, 8)}
                </Link>
                {attempt.ticketType && <span className="validations__muted"> {TYPE[attempt.ticketType]}</span>}
              </td>
              <td>
                <LineChip lineId={attempt.lineId} lines={lines} />
              </td>
              <td className="attempt__id">{attempt.tripId}</td>
              <td className="attempt__id">{attempt.stopId}</td>
              <td className="attempt__result">
                {attempt.result === "ACCEPTED" ? (
                  <strong className="result-chip">Accepted</strong>
                ) : (
                  <>
                    <strong className="result-chip">Refused</strong>
                    <span className="validations__muted attempt__reason">
                      {" "}
                      {attempt.reason ? REASON_TEXT[attempt.reason] : ""}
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
  const lineNames = lines.kind === "success" ? lines.data : undefined;

  return (
    <>
      <PageIntro title="Validation activity">Every validation attempt of a day, accepted or refused.</PageIntro>
      <p className="occupancy-back">
        <Link href="/staff">Staff area</Link>
      </p>

      <section className="glass glass--card validations validations--lookup" aria-labelledby="ticket-lookup">
        <StaffMotion motionKey={`ticket|${ticketId ?? ""}`}>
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
              <Attempts
                attempts={usage.data.attempts}
                caption="Validation attempts of the ticket, oldest first"
                lines={lineNames}
              />
            </div>
          ) : null}
        </StaffMotion>
      </section>

      <section className="glass glass--card validations" aria-labelledby="day-activity">
        <h2 id="day-activity" className="validations__title">
          Activity of a day
        </h2>
        <StaffMotion motionKey={`day|${date}|${line ?? ""}|${trip ?? ""}|${result ?? ""}`}>
          <form className="validations__filters" action="/staff/validations" method="get">
            <FormDate name="date" label="Service day" value={date} today={lisbonNow().date} />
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
            <FormChoice
              name="result"
              label="Result"
              value={result ?? ""}
              options={[
                { value: "", label: "All" },
                { value: "ACCEPTED", label: "Accepted" },
                { value: "REFUSED", label: "Refused" },
              ]}
            />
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
              <AttemptTotals accepted={activity.data.accepted} refused={activity.data.refused}>
                {activity.data.truncated && <span className="stat stat--period">Showing the newest 500.</span>}
              </AttemptTotals>
              <Attempts
                attempts={activity.data.attempts}
                caption={`Validation attempts of ${date}, newest first`}
                lines={lineNames}
              />
            </>
          )}
        </StaffMotion>
      </section>
    </>
  );
}
