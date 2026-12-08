import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ServiceDayType } from "../../../lib/core-api";
import {
  getStaffTicket,
  getSubscriptionCounts,
  getTimetableVersion,
  listDisruptionHistory,
  listProcessedChanges,
  listTimetableVersions,
  listValidationHistory,
} from "../../../lib/history-api";
import type { TargetKind } from "../../../lib/notifications-api";
import { NO_NAMES, placeNames } from "../../../lib/place-names";
import { lisbonNow } from "../../../lib/service-day";
import { EXPIRED_SESSION_PATH, SESSION_COOKIE, readSession } from "../../../lib/session";
import { formatPrice } from "../../../lib/tickets-api";
import { cachedLines } from "../../../lib/timetable-cache";
import type { ValidationResult } from "../../../lib/validations-api";
import { FormChoice, FormDate } from "../../ui/FormFields";
import { StaffMotion } from "../../ui/StaffMotion";
import {
  AttemptTable,
  AttemptTotals,
  HistoryTabs,
  STATUS,
  StateChanges,
  TICKET_TYPE,
  Unavailable,
  addDays,
  day,
  isDay,
  when,
} from "../../ui/history";
import PageIntro from "../../ui/PageIntro";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "History — MetroIsJustABus",
};

const BASE = "/staff/history";
const TABS = [
  { id: "validations", label: "Validations" },
  { id: "tickets", label: "Tickets" },
  { id: "disruptions", label: "Disruptions" },
  { id: "timetables", label: "Timetables" },
  { id: "notifications", label: "Notifications" },
];
const DAY_TYPES: { value: ServiceDayType; label: string }[] = [
  { value: "WEEKDAY", label: "Weekdays" },
  { value: "SATURDAY", label: "Saturdays" },
  { value: "SUNDAY_OR_HOLIDAY", label: "Sundays and holidays" },
];
const DISRUPTION_TYPE = { DELAY: "Delay", CANCELLATION: "Cancellation", DIVERSION: "Diversion", STOP: "Stop closed" };
const STATE = { UPCOMING: "Upcoming", ACTIVE: "Active", ENDED: "Ended", CLOSED: "Closed" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Params = Record<string, string | undefined>;
type Props = { searchParams: Promise<Params> };

function text(value: string | undefined): string | undefined {
  return value?.trim() || undefined;
}

/** Hidden fields that keep the tab when a filter form is sent. */
function Keep({ tab }: { tab: string }) {
  return <input type="hidden" name="tab" value={tab} />;
}

function PeriodFields({ from, to }: { from: string; to: string }) {
  const today = lisbonNow().date;
  return (
    <>
      <FormDate name="from" label="From" value={from} today={today} />
      <FormDate name="to" label="To" value={to} today={today} />
    </>
  );
}

function BadPeriod() {
  return (
    <p role="alert" className="notice notice--error">
      Choose a period of at most 31 days whose end is not before its start.
    </p>
  );
}

function link(params: Params): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) if (value) query.set(name, value);
  return `${BASE}?${query}`;
}

async function Validations({ token, params, from, to }: { token: string; params: Params; from: string; to: string }) {
  const line = text(params.line);
  const trip = text(params.trip);
  const ticket = text(params.ticket);
  const result: ValidationResult | undefined =
    params.result === "ACCEPTED" || params.result === "REFUSED" ? params.result : undefined;
  const before = text(params.before);
  const [answer, lines] = await Promise.all([
    listValidationHistory(token, {
      from,
      to,
      lineId: line,
      tripId: trip,
      ticketId: ticket && UUID.test(ticket) ? ticket : undefined,
      result,
      before,
    }),
    cachedLines(),
  ]);
  if (answer.kind === "unauthenticated") redirect(EXPIRED_SESSION_PATH);
  const names = answer.kind === "success" ? await placeNames(answer.data.records) : NO_NAMES;
  return (
    <>
      <form className="validations__filters" action={BASE} method="get">
        <Keep tab="validations" />
        <PeriodFields from={from} to={to} />
        <div className="field">
          <label htmlFor="history-line">Line</label>
          <select id="history-line" name="line" className="input input--plain" defaultValue={line ?? ""}>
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
          <label htmlFor="history-trip">Trip</label>
          <input id="history-trip" name="trip" className="input input--plain" defaultValue={trip ?? ""} />
        </div>
        <div className="field">
          <label htmlFor="history-ticket">Ticket</label>
          <input id="history-ticket" name="ticket" className="input input--plain" defaultValue={ticket ?? ""} />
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
      {ticket && !UUID.test(ticket) && (
        <p role="alert" className="notice notice--error">
          This is not a ticket identifier; it was not used as a filter.
        </p>
      )}
      {answer.kind === "refused" ? (
        <BadPeriod />
      ) : answer.kind !== "success" ? (
        <Unavailable what="Validations" />
      ) : (
        <>
          <AttemptTotals accepted={answer.data.accepted} refused={answer.data.refused}>
            <span className="stat stat--period">
              {day(answer.data.from)} – {day(answer.data.to)}
            </span>
          </AttemptTotals>
          <AttemptTable
            attempts={answer.data.records}
            caption={`Validation attempts from ${from} to ${to}, newest first`}
            ticketLink={(id) => link({ tab: "tickets", ticket: id })}
            names={names}
          />
          {answer.data.before && (
            <p className="history-more">
              <Link
                className="btn btn--outline"
                href={link({
                  ...params,
                  tab: "validations",
                  from,
                  to,
                  before: answer.data.before,
                })}
              >
                Older attempts
              </Link>
            </p>
          )}
        </>
      )}
    </>
  );
}

async function Tickets({ token, params }: { token: string; params: Params }) {
  const ticket = text(params.ticket);
  const answer = ticket && UUID.test(ticket) ? await getStaffTicket(token, ticket) : null;
  if (answer?.kind === "unauthenticated") redirect(EXPIRED_SESSION_PATH);
  const names = answer?.kind === "success" ? await placeNames(answer.data.attempts) : NO_NAMES;
  return (
    <>
      <form className="validations__filters" action={BASE} method="get">
        <Keep tab="tickets" />
        <div className="field">
          <label htmlFor="history-ticket-id">Ticket identifier</label>
          <input id="history-ticket-id" name="ticket" className="input input--plain" defaultValue={ticket ?? ""} />
        </div>
        <button type="submit" className="btn btn--outline">
          Look up
        </button>
      </form>
      {ticket && !UUID.test(ticket) ? (
        <p role="alert" className="notice notice--error">
          This is not a ticket identifier.
        </p>
      ) : answer?.kind === "refused" ? (
        <p role="alert" className="notice notice--error">
          No ticket has this identifier.
        </p>
      ) : answer && answer.kind !== "success" ? (
        <Unavailable what="Tickets" />
      ) : answer?.kind === "success" ? (
        <div className="validations__ticket">
          <dl className="validations__facts">
            <div>
              <dt>Type</dt>
              <dd>{answer.data.name || TICKET_TYPE[answer.data.ticketType]}</dd>
            </div>
            <div>
              <dt>Price paid</dt>
              <dd>{formatPrice(answer.data.pricePaidCents)}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>{STATUS[answer.data.status]}</dd>
            </div>
            <div>
              <dt>Bought</dt>
              <dd>{when(answer.data.purchasedAt)}</dd>
            </div>
          </dl>
          <h3 className="validations__title">Changes of state</h3>
          <StateChanges changes={answer.data.stateChanges} />
          <h3 className="validations__title">Validation attempts</h3>
          <AttemptTable
            attempts={answer.data.attempts}
            caption="Validation attempts of the ticket, oldest first"
            names={names}
          />
        </div>
      ) : null}
    </>
  );
}

async function Disruptions({ from, to }: { from: string; to: string }) {
  const answer = await listDisruptionHistory(from, to);
  const names =
    answer.kind === "success"
      ? await placeNames(
          answer.data.flatMap((item) =>
            item.lineId && item.tripId && item.serviceDate
              ? [{ lineId: item.lineId, tripId: item.tripId, serviceDate: item.serviceDate }]
              : [],
          ),
        )
      : NO_NAMES;
  const lineName = (id: string | null) => names.lines.find((line) => line.lineId === id)?.designation ?? id;
  const stopName = (id: string | null) => (id && names.stops.get(id)) || id;
  return (
    <>
      <form className="validations__filters" action={BASE} method="get">
        <Keep tab="disruptions" />
        <PeriodFields from={from} to={to} />
        <button type="submit" className="btn btn--primary">
          Show
        </button>
      </form>
      {answer.kind === "refused" ? (
        <BadPeriod />
      ) : answer.kind !== "success" ? (
        <Unavailable what="Disruptions" />
      ) : answer.data.length === 0 ? (
        <p role="status">No disruptions in this period.</p>
      ) : (
        <ul className="history-list">
          {answer.data.map((item) => (
            <li key={item.disruptionId} className="history-item" data-state={item.state}>
              <p className="history-item__head">
                <strong>{DISRUPTION_TYPE[item.type]}</strong>
                <span>
                  {item.scope === "STOP" ? `Stop ${stopName(item.stopId)}` : `Line ${lineName(item.lineId)}`}
                  {item.tripId
                    ? ` · trip ${names.trips.get(item.tripId) ?? item.tripId} on ${item.serviceDate ? day(item.serviceDate) : ""}`
                    : ""}
                </span>
                <span className="owned__status">{STATE[item.state]}</span>
              </p>
              <p className="validations__muted">
                Planned for {when(item.periodStart)} – {when(item.periodEnd)}
                {item.delayMinutes !== null ? ` · ${item.delayMinutes} min late` : ""}
                {item.affectedStopIds.length > 0 ? ` · not served: ${item.affectedStopIds.map(stopName).join(", ")}` : ""}
              </p>
              {item.notice && <p className="inbox-item__notice">{item.notice}</p>}
              <p className="validations__muted">
                Recorded by {item.createdBy}, {when(item.createdAt)}
                {item.closedAt ? ` · closed by ${item.closedBy ?? "staff"}, ${when(item.closedAt)}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

async function Timetables({ params }: { params: Params }) {
  const lines = await cachedLines();
  const pairs =
    lines.kind === "success"
      ? lines.data.flatMap((line) =>
          line.directions.map((direction) => ({
            value: `${line.lineId}|${direction.directionId}`,
            label: `${line.designation}: ${direction.originLabel} → ${direction.destinationLabel}`,
          })),
        )
      : [];
  const chosen = pairs.find(({ value }) => value === params.direction) ?? pairs[0];
  const dayType = DAY_TYPES.find(({ value }) => value === params.day)?.value ?? "WEEKDAY";
  const [lineId, directionId] = chosen ? chosen.value.split("|") : [undefined, undefined];
  const [versions, opened] = await Promise.all([
    lineId && directionId ? listTimetableVersions(lineId, directionId, dayType) : Promise.resolve(null),
    lineId && directionId && text(params.version)
      ? getTimetableVersion(lineId, directionId, dayType, text(params.version)!)
      : Promise.resolve(null),
  ]);
  return (
    <>
      <form className="validations__filters" action={BASE} method="get">
        <Keep tab="timetables" />
        <div className="field">
          <label htmlFor="history-direction">Line and direction</label>
          <select id="history-direction" name="direction" className="input input--plain" defaultValue={chosen?.value}>
            {pairs.map((pair) => (
              <option key={pair.value} value={pair.value}>
                {pair.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="history-day">Kind of day</label>
          <select id="history-day" name="day" className="input input--plain" defaultValue={dayType}>
            {DAY_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn btn--primary">
          Show
        </button>
      </form>
      {lines.kind !== "success" || !versions || versions.kind !== "success" ? (
        <Unavailable what="Timetables" />
      ) : versions.data.length === 0 ? (
        <p role="status">No timetable for this line, direction and kind of day.</p>
      ) : (
        <ul className="history-list">
          {versions.data.map((version) => (
            <li key={version.timetableVersionId} className="history-item">
              <p className="history-item__head">
                <strong>From {day(version.effectiveFrom)}</strong>
                {version.effectiveTo && <span>to {day(version.effectiveTo)}</span>}
                {version.inEffect && <span className="owned__status">In effect</span>}
              </p>
              <p className="validations__muted">
                {version.sourceDocumentName ? `Source: ${version.sourceDocumentName}` : "Defined by staff"} ·{" "}
                <Link
                  href={link({
                    tab: "timetables",
                    direction: chosen?.value,
                    day: dayType,
                    version: version.timetableVersionId,
                  })}
                >
                  Open
                </Link>
              </p>
            </li>
          ))}
        </ul>
      )}
      {opened &&
        (opened.kind === "success" ? (
          <div className="validations__table-wrap">
            <h3 className="validations__title">Version from {day(opened.data.effectiveFrom)}</h3>
            <table className="validations__table">
              <caption className="visually-hidden">Trips of the version, as they were</caption>
              <thead>
                <tr>
                  <th scope="col">Trip</th>
                  <th scope="col">First stop</th>
                  <th scope="col">Last stop</th>
                </tr>
              </thead>
              <tbody>
                {opened.data.trips.map((trip) => {
                  const first = trip.stops[0];
                  const last = trip.stops.at(-1);
                  return (
                    <tr key={trip.tripId}>
                      <td>{trip.tripId}</td>
                      <td>{first ? `${first.scheduledTime} ${first.name}` : ""}</td>
                      <td>{last ? `${last.scheduledTime} ${last.name}` : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : opened.kind === "not-found" ? (
          <p role="alert" className="notice notice--error">
            This timetable version does not exist.
          </p>
        ) : (
          <Unavailable what="Timetables" />
        ))}
    </>
  );
}

function summaryText(summary: Record<string, unknown> | null): string {
  if (!summary) return "No passenger was affected.";
  const type = typeof summary.type === "string" ? summary.type : "";
  const line = summary.line as { name?: unknown } | undefined;
  const parts = [
    type === "SCHEDULE" ? "Timetable change" : ((DISRUPTION_TYPE as Record<string, string>)[type] ?? "Change"),
  ];
  if (line && typeof line.name === "string") parts.push(`line ${line.name}`);
  if (typeof summary.delayMinutes === "number") parts.push(`${summary.delayMinutes} min late`);
  return parts.join(" · ");
}

async function Notifications({ token, params, from, to }: { token: string; params: Params; from: string; to: string }) {
  const kind: TargetKind = params.kind === "STOP" || params.kind === "TRIP" ? params.kind : "LINE";
  const target = text(params.target);
  const [changes, counts, lines] = await Promise.all([
    listProcessedChanges(token, from, to, text(params.before)),
    target ? getSubscriptionCounts(token, kind, target, from, to) : Promise.resolve(null),
    cachedLines(),
  ]);
  if (changes.kind === "unauthenticated" || counts?.kind === "unauthenticated") redirect(EXPIRED_SESSION_PATH);
  return (
    <>
      <form className="validations__filters" action={BASE} method="get">
        <Keep tab="notifications" />
        <PeriodFields from={from} to={to} />
        <div className="field">
          <label htmlFor="history-kind">Followed</label>
          <select id="history-kind" name="kind" className="input input--plain" defaultValue={kind}>
            <option value="LINE">Line</option>
            <option value="STOP">Stop</option>
            <option value="TRIP">Trip</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="history-target">Line, stop or trip identifier</label>
          <input
            id="history-target"
            name="target"
            className="input input--plain"
            list="history-lines"
            defaultValue={target ?? ""}
          />
          <datalist id="history-lines">
            {lines.kind === "success" && lines.data.map((line) => <option key={line.lineId} value={line.lineId} />)}
          </datalist>
        </div>
        <button type="submit" className="btn btn--primary">
          Show
        </button>
      </form>
      <p className="validations__muted">Counts only: no passenger is identified here.</p>
      {counts &&
        (counts.kind === "success" ? (
          <p className="validations__totals" role="status">
            <span>
              <strong>{counts.data.active}</strong> following {target} now
            </span>
            <span>
              <strong>{counts.data.cancelled}</strong> cancelled
            </span>
            <span>
              <strong>{counts.data.days.reduce((sum, item) => sum + item.created, 0)}</strong> new in the period
            </span>
          </p>
        ) : counts.kind === "refused" ? (
          <BadPeriod />
        ) : (
          <Unavailable what="Subscriptions" />
        ))}
      {changes.kind === "refused" ? (
        <BadPeriod />
      ) : changes.kind !== "success" ? (
        <Unavailable what="Notifications" />
      ) : changes.data.records.length === 0 ? (
        <p role="status">No changes were processed in this period.</p>
      ) : (
        <>
          <div className="validations__table-wrap">
            <table className="validations__table">
              <caption className="visually-hidden">Processed changes, newest first</caption>
              <thead>
                <tr>
                  <th scope="col">Processed</th>
                  <th scope="col">Change</th>
                  <th scope="col">Notified</th>
                  <th scope="col">Read</th>
                </tr>
              </thead>
              <tbody>
                {changes.data.records.map((change) => (
                  <tr key={change.changeId}>
                    <td>{when(change.processedAt)}</td>
                    <td>{summaryText(change.summary)}</td>
                    <td>{change.notified}</td>
                    <td>{change.read}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {changes.data.before && (
            <p className="history-more">
              <Link
                className="btn btn--outline"
                href={link({
                  ...params,
                  tab: "notifications",
                  from,
                  to,
                  before: changes.data.before,
                })}
              >
                Older changes
              </Link>
            </p>
          )}
        </>
      )}
    </>
  );
}

/**
 * The staff history (011 US1, US3, US4; FR-001 to FR-009, FR-015): validations of a period, one ticket with its
 * changes of state, disruptions, timetable versions, and processed changes and subscriptions as counts (C-02). Each
 * tab asks the service that owns its records. Read only. Guarded by `proxy.ts` and the services.
 */
export default async function StaffHistoryPage({ searchParams }: Props) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !readSession(token)) redirect(EXPIRED_SESSION_PATH);
  const params = await searchParams;
  const tab = TABS.some(({ id }) => id === params.tab) ? params.tab! : "validations";
  const today = lisbonNow().date;
  const to = isDay(params.to) ? params.to : today;
  const from = isDay(params.from) ? params.from : addDays(to, -6);
  // Called, not rendered as elements: each part awaits its own service before the page is sent.
  const content = await {
    validations: () => Validations({ token, params, from, to }),
    tickets: () => Tickets({ token, params }),
    disruptions: () => Disruptions({ from, to }),
    timetables: () => Timetables({ params }),
    notifications: () => Notifications({ token, params, from, to }),
  }[tab]!();

  return (
    <>
      <PageIntro title="History">What happened in the service: kept without deletion, consulted here.</PageIntro>
      <p className="occupancy-back">
        <Link href="/staff">Staff area</Link>
      </p>
      <HistoryTabs base={BASE} tabs={TABS} current={tab} />
      <section className="glass glass--card validations" aria-label={TABS.find(({ id }) => id === tab)!.label}>
        <StaffMotion motionKey={JSON.stringify(params)}>{content}</StaffMotion>
      </section>
    </>
  );
}
