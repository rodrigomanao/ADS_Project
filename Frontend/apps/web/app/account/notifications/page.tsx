import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { CSSProperties } from "react";
import {
  listNotifications,
  type DisruptionNotification,
  type Notification,
  type ScheduleNotification,
} from "../../../lib/notifications-api";
import { EXPIRED_SESSION_PATH, SESSION_COOKIE, readSession } from "../../../lib/session";
import { AlertIcon, BellIcon, CalendarIcon, ClockIcon, CloseIcon, MapIcon } from "../../ui/icons";
import PageIntro from "../../ui/PageIntro";
import { InboxMotion } from "./InboxMotion";
import { MarkForm } from "./MarkForm";
import { isNotificationId } from "./state";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Notifications — MetroIsJustABus",
};

const PAGE = "/account/notifications";
const TYPE = {
  DELAY: "Delay",
  CANCELLATION: "Cancellation",
  DIVERSION: "Diversion",
  STOP: "Stop closed",
  SCHEDULE: "Timetable change",
  OTHER: "Change",
} as const;
const DAYS = { WEEKDAY: "weekdays", SATURDAY: "Saturdays", SUNDAY_OR_HOLIDAY: "Sundays and holidays" } as const;

/** Dates are shown in Portugal's local time (conventions.md). */
const DAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", day: "numeric", month: "short", year: "numeric" });
const CLOCK = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit" });

/** "Today", "Yesterday" or the day, in Lisbon time, to group the list (2026-12-04, @rodrigomanao). */
function dayLabel(instant: string): string {
  const key = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(date);
  const now = new Date();
  const day = key(new Date(instant));
  if (day === key(now)) return "Today";
  if (day === key(new Date(now.getTime() - 86_400_000))) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", weekday: "long", day: "numeric", month: "long" }).format(new Date(instant));
}

/** A service day, which has no hour. */
function dayOf(date: string): string {
  return DAY.format(new Date(`${date}T12:00:00Z`));
}

function at(instant: string): string {
  const date = new Date(instant);
  return `${DAY.format(date)}, ${CLOCK.format(date)}`;
}

/** The second day only when it is another one. */
function period(start: string, end: string): string {
  const sameDay = DAY.format(new Date(start)) === DAY.format(new Date(end));
  return `${at(start)} – ${sameDay ? CLOCK.format(new Date(end)) : at(end)}`;
}

/** The trip as a passenger knows it, never by its identifier (FR-016). */
function trip({ direction, serviceDate, departureAt }: DisruptionNotification): string {
  const parts = ["Trip"];
  if (direction && direction.name !== direction.id) parts.push(direction.name);
  const day = serviceDate && dayOf(serviceDate);
  if (day) parts.push(`on ${day}`);
  if (!departureAt) return parts.join(" ");
  const departure = new Date(departureAt);
  const nextDay = day && day !== DAY.format(departure) ? " (next day)" : "";
  return `${parts.join(" ")}, leaving at ${CLOCK.format(departure)}${nextDay}`;
}

function Disruption({ item }: { item: DisruptionNotification }) {
  return (
    <>
      {item.line && <p className="inbox-item__where">Line {item.line.name}</p>}
      {item.scope === "TRIP" && <p className="inbox-item__where">{trip(item)}</p>}
      {item.stops.length > 0 && <p>Not served: {item.stops.map(({ name }) => name).join(", ")}</p>}
      {item.delayMinutes !== undefined && <p className="inbox-item__delay">{item.delayMinutes} min late</p>}
      <p>Planned for {period(item.periodStart, item.periodEnd)}</p>
      {item.notice && <p className="inbox-item__notice">{item.notice}</p>}
    </>
  );
}

/** A new timetable, and the trips that stop being followed with it (FR-024, FR-026). */
function TimetableChange({ item }: { item: ScheduleNotification }) {
  const from = dayOf(item.effectiveFrom);
  return (
    <>
      <p className="inbox-item__where">Line {item.line.name}</p>
      {item.direction.name !== item.direction.id && <p className="inbox-item__where">{item.direction.name}</p>}
      <p>
        New timetable for {DAYS[item.serviceDayType]}, from {from}
      </p>
      {item.endingTrips.length > 0 && (
        <p>
          You stop following from {from}: {item.endingTrips.join("; ")}. <Link href="/account/subscriptions">Choose another trip</Link>
        </p>
      )}
    </>
  );
}

/** A mark for each kind of change, in its colour (2026-12-04, @rodrigomanao): read at a glance, named by the title. */
const MARK = { DELAY: ClockIcon, CANCELLATION: CloseIcon, DIVERSION: MapIcon, STOP: AlertIcon, SCHEDULE: CalendarIcon, OTHER: BellIcon } as const;

function Item({ item }: { item: Notification }) {
  const title = `notification-${item.id}`;
  const Mark = MARK[item.type];
  return (
    <article className="inbox-item" data-type={item.type} data-read={item.read} aria-labelledby={title}>
      <span className="inbox-item__mark" aria-hidden="true">
        <Mark />
      </span>
      <div className="inbox-item__body">
        <header className="inbox-item__head">
          <h2 id={title}>{TYPE[item.type]}</h2>
          <span className="inbox-item__state">{item.read ? "Read" : "Unread"}</span>
        </header>
        {item.type === "SCHEDULE" ? <TimetableChange item={item} /> : item.type !== "OTHER" && <Disruption item={item} />}
        <p className="inbox-item__meta">
          {item.because.length > 0 && <>You follow {item.because.join("; ")}. </>}Received {at(item.receivedAt)}.
        </p>
        <footer className="inbox-item__foot">
          <Link href="/timetables" className="inbox-item__link">
            See the timetables for the current state
          </Link>
          {!item.read && <MarkForm ids={[item.id]} text="Mark as read" label={`Mark as read: ${TYPE[item.type]}, received ${at(item.receivedAt)}`} />}
        </footer>
      </div>
    </article>
  );
}

type Props = { searchParams: Promise<{ before?: string | string[] }> };

/**
 * The passenger's notifications, newest first, 50 at a time (feature 009, US3; RF-17). Guarded by `proxy.ts`;
 * `notification` gives only the caller's own. Works without `core` (FR-021).
 */
export default async function NotificationsPage({ searchParams }: Props) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !readSession(token)) redirect(EXPIRED_SESSION_PATH);
  const asked = (await searchParams).before;
  const before = isNotificationId(asked) ? asked : undefined;
  const inbox = await listNotifications(token, before);
  if (inbox.kind === "unauthenticated") redirect(EXPIRED_SESSION_PATH);
  const found = inbox.kind === "success" ? inbox.data.notifications : [];
  const unread = found.filter(({ read }) => !read).map(({ id }) => id);

  // Kinds of change on this page, for the summary card.
  const kinds = (Object.keys(TYPE) as (keyof typeof TYPE)[])
    .map((kind) => ({ kind, count: found.filter((item) => item.type === kind).length }))
    .filter(({ count }) => count > 0);
  // The list, with a label before the first notification of each day (Lisbon time).
  const rows: ({ day: string } | { item: Notification })[] = [];
  let lastDay = "";
  for (const item of found) {
    const day = dayLabel(item.receivedAt);
    if (day !== lastDay) rows.push({ day });
    lastDay = day;
    rows.push({ item });
  }

  return (
    <>
      <PageIntro title="Notifications">Changes to the lines, stops and trips you follow.</PageIntro>
      <p className="occupancy-back enter" style={{ "--i": 1 } as CSSProperties}>
        <Link href="/account">My account</Link>
      </p>
      <div className="inbox-layout">
        <aside className="glass glass--card inbox-side enter" style={{ "--i": 2 } as CSSProperties} aria-label="Summary">
          <span className={`inbox-side__bell${unread.length > 0 ? " has-unread" : ""}`} aria-hidden="true">
            <BellIcon />
          </span>
          <p className="inbox-side__count">
            <strong>{unread.length}</strong> {unread.length === 1 ? "unread notification" : "unread notifications"}
          </p>
          {kinds.length > 0 && (
            <ul className="inbox-side__kinds" aria-label="On this page">
              {kinds.map(({ kind, count }) => (
                <li key={kind} data-type={kind}>
                  <span className="inbox-side__swatch" aria-hidden="true" />
                  {TYPE[kind]}
                  <span className="inbox-side__number">{count}</span>
                </li>
              ))}
            </ul>
          )}
          {unread.length > 0 && <MarkForm ids={unread} text="Mark all on this page as read" />}
          <Link href="/account/subscriptions" className="inbox-side__follow">
            What I follow
          </Link>
        </aside>

        <section className="inbox enter" style={{ "--i": 3 } as CSSProperties} aria-label="Inbox">
          {inbox.kind !== "success" ? (
            <p role="alert" className="notice notice--error">
              Your notifications are temporarily unavailable. Try again in a moment.
            </p>
          ) : found.length === 0 ? (
            <p className="glass glass--card follows__empty inbox__empty">
              {before === undefined ? "You have no notifications yet." : "There are no older notifications."}
            </p>
          ) : (
            <InboxMotion unread={unread.length}>
              <ul className="inbox__list" aria-label="Notifications">
                {rows.map((row) =>
                  "day" in row ? (
                    <li key={`day-${row.day}`} className="inbox__day">
                      {row.day}
                    </li>
                  ) : (
                    <li key={row.item.id} className="inbox__entry" data-id={row.item.id} data-type={row.item.type} data-read={row.item.read}>
                      <span className="inbox__node" aria-hidden="true" />
                      <Item item={row.item} />
                    </li>
                  ),
                )}
              </ul>
            </InboxMotion>
          )}
          {(before !== undefined || (inbox.kind === "success" && inbox.data.more)) && (
            <nav className="inbox__pages" aria-label="Pages of notifications">
              {before !== undefined && (
                <Link href={PAGE} className="btn btn--outline">
                  Newest
                </Link>
              )}
              {inbox.kind === "success" && inbox.data.more && found.length > 0 && (
                <Link href={`${PAGE}?before=${found[found.length - 1].id}`} className="btn btn--outline">
                  Older
                </Link>
              )}
            </nav>
          )}
        </section>
      </div>
    </>
  );
}
