import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { listOwnTicketHistory, listOwnValidations } from "../../../lib/history-api";
import { listNotifications, type Notification } from "../../../lib/notifications-api";
import { placeNames } from "../../../lib/place-names";
import { EXPIRED_SESSION_PATH, SESSION_COOKIE, readSession } from "../../../lib/session";
import { formatPrice } from "../../../lib/tickets-api";
import { AttemptTable, HistoryTabs, STATUS, StateChanges, TICKET_TYPE, Unavailable, when } from "../../ui/history";
import PageIntro from "../../ui/PageIntro";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My history — MetroIsJustABus",
};

const BASE = "/account/history";
const TABS = [
  { id: "tickets", label: "Tickets" },
  { id: "validations", label: "Validations" },
  { id: "notifications", label: "Notifications" },
];
const CHANGE = {
  DELAY: "Delay",
  CANCELLATION: "Cancellation",
  DIVERSION: "Diversion",
  STOP: "Stop closed",
  SCHEDULE: "Timetable change",
  OTHER: "Change",
} as const;

type Props = { searchParams: Promise<{ tab?: string; before?: string }> };

function Empty({ children }: { children: string }) {
  return <p role="status">{children}</p>;
}

async function Tickets({ token }: { token: string }) {
  const answer = await listOwnTicketHistory(token);
  if (answer.kind === "unauthenticated") redirect(EXPIRED_SESSION_PATH);
  if (answer.kind !== "success") return <Unavailable what="Tickets" />;
  if (answer.data.length === 0) return <Empty>You have no tickets yet.</Empty>;
  return (
    <ul className="history-list">
      {answer.data.map((ticket) => (
        <li key={ticket.id} className="history-item" data-status={ticket.status}>
          <p className="history-item__head">
            <strong>{ticket.name || TICKET_TYPE[ticket.ticketType]}</strong>
            <span className="owned__status">{STATUS[ticket.status]}</span>
          </p>
          <p className="validations__muted">
            Bought {when(ticket.purchasedAt)} for {formatPrice(ticket.pricePaidCents)}
          </p>
          <StateChanges changes={ticket.stateChanges} />
        </li>
      ))}
    </ul>
  );
}

async function Validations({ token, before }: { token: string; before?: string }) {
  const answer = await listOwnValidations(token, before);
  if (answer.kind === "unauthenticated") redirect(EXPIRED_SESSION_PATH);
  if (answer.kind === "refused") return <Empty>This page of your validations does not exist.</Empty>;
  if (answer.kind !== "success") return <Unavailable what="Validations" />;
  if (answer.data.records.length === 0 && !before) return <Empty>You have not validated a ticket yet.</Empty>;
  const names = await placeNames(answer.data.records);
  return (
    <>
      <AttemptTable attempts={answer.data.records} caption="My validation attempts, newest first" names={names} />
      {answer.data.before && (
        <p className="history-more">
          <Link
            className="btn btn--outline"
            href={`${BASE}?tab=validations&before=${encodeURIComponent(answer.data.before)}`}
          >
            Older attempts
          </Link>
        </p>
      )}
    </>
  );
}

function where(item: Notification): string {
  if ("line" in item && item.line) return `Line ${item.line.name}`;
  if ("stops" in item && item.stops.length > 0) return item.stops.map(({ name }) => name).join(", ");
  return "";
}

async function Notifications({ token, before }: { token: string; before?: string }) {
  const answer = await listNotifications(token, before);
  if (answer.kind === "unauthenticated") redirect(EXPIRED_SESSION_PATH);
  if (answer.kind === "refused") return <Empty>This page of your notifications does not exist.</Empty>;
  if (answer.kind !== "success") return <Unavailable what="Notifications" />;
  const { notifications, more } = answer.data;
  if (notifications.length === 0 && !before) return <Empty>You have not received notifications yet.</Empty>;
  const oldest = notifications.at(-1);
  return (
    <>
      <ul className="history-list">
        {notifications.map((item) => (
          <li key={item.id} className="history-item">
            <p className="history-item__head">
              <strong>{CHANGE[item.type]}</strong> <span>{where(item)}</span>
            </p>
            <p className="validations__muted">
              Received {when(item.receivedAt)}
              {item.read ? (item.readAt ? ` · read ${when(item.readAt)}` : " · read") : " · not read"}
            </p>
            {"notice" in item && item.notice && <p className="inbox-item__notice">{item.notice}</p>}
          </li>
        ))}
      </ul>
      {more && oldest && (
        <p className="history-more">
          <Link className="btn btn--outline" href={`${BASE}?tab=notifications&before=${oldest.id}`}>
            Older notifications
          </Link>
        </p>
      )}
      <p className="validations__muted">
        To mark notifications as read, open <Link href="/account/notifications">Notifications</Link>.
      </p>
    </>
  );
}

/**
 * The passenger's "my history" (011 US2; FR-010 to FR-012, FR-014, FR-015): their tickets with every change of
 * state, their validation attempts, accepted and refused (C-01), and all their notifications. Each tab asks one
 * service, so one can be unavailable alone. Consulting marks nothing as read. Guarded by `proxy.ts` and the services.
 */
export default async function MyHistoryPage({ searchParams }: Props) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !readSession(token)) redirect(EXPIRED_SESSION_PATH);
  const params = await searchParams;
  const tab = TABS.some(({ id }) => id === params.tab) ? params.tab! : "tickets";
  const before = params.before?.trim() || undefined;
  // Called, not rendered as elements: each part awaits its own service before the page is sent.
  const content =
    tab === "validations"
      ? await Validations({ token, before })
      : tab === "notifications"
        ? await Notifications({ token, before })
        : await Tickets({ token });

  return (
    <>
      <PageIntro title="My history">What happened to your tickets, your validations and your notifications.</PageIntro>
      <p className="occupancy-back">
        <Link href="/account">My account</Link>
      </p>
      <HistoryTabs base={BASE} tabs={TABS} current={tab} />
      <section className="glass glass--card validations" aria-label={TABS.find(({ id }) => id === tab)!.label}>
        {content}
      </section>
    </>
  );
}
