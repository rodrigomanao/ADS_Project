import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { countUnread, listNotifications, type Notification } from "../../../../lib/notifications-api";
import { readSession, SESSION_COOKIE } from "../../../../lib/session";

export const dynamic = "force-dynamic";

/** A notification as the toast shows it: what happened and where, in a few words. */
export type ToastNotification = { id: number; title: string; detail: string };

/**
 * What the header's bell uses: the unread number (`null` when not known), the sign-in it belongs to (`session`,
 * the session's expiry, which a new sign-in changes), and, when asked with `?latest=1`, the newest unread
 * notifications for a toast.
 */
export type UnreadAnswer = { unread: number | null; session?: string; latest?: ToastNotification[] };

/** How many notifications one toast names. */
const LATEST = 3;

const TITLE = {
  DELAY: "Delay",
  CANCELLATION: "Cancellation",
  DIVERSION: "Diversion",
  STOP: "Stop closed",
  SCHEDULE: "Timetable change",
  OTHER: "Change",
} as const;
const DAYS = { WEEKDAY: "weekdays", SATURDAY: "Saturdays", SUNDAY_OR_HOLIDAY: "Sundays and holidays" } as const;
const DAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", day: "numeric", month: "short" });

/** A short line for the toast; the notifications page has the whole notification (009). */
function summary(item: Notification): ToastNotification {
  const title = TITLE[item.type];
  if (item.type === "SCHEDULE") {
    const from = DAY.format(new Date(`${item.effectiveFrom}T12:00:00Z`));
    return { id: item.id, title, detail: `Line ${item.line.name}: new timetable for ${DAYS[item.serviceDayType]} from ${from}` };
  }
  if (item.type === "OTHER") return { id: item.id, title, detail: "A change to something you follow" };
  const stops = item.stops.map(({ name }) => name).join(", ");
  const what =
    item.delayMinutes !== undefined
      ? `${item.delayMinutes} min late`
      : stops
        ? `not served: ${stops}`
        : item.type === "CANCELLATION"
          ? "a trip does not run"
          : "a change to the service";
  // Without a line (a stop that is followed), the sentence starts with what happened.
  const detail = item.line ? `Line ${item.line.name}: ${what}` : `${what.charAt(0).toUpperCase()}${what.slice(1)}`;
  return { id: item.id, title, detail };
}

/**
 * The passenger's unread notifications for the bell and its toasts in the header (2026-12-04, @rodrigomanao; feature
 * 009 FR-019). The header is part of the layout, which Next.js keeps across pages, so the bell asks again on each
 * page instead of reading it once on the server. Only for a passenger session; `notification` checks the token again
 * (TD-01). When it does not answer, the bell shows no number, no toast shows and nothing else fails.
 */
export async function GET(request: Request) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = readSession(token);
  const headers = { "Cache-Control": "no-store" };
  if (!token || !session || session.profile !== "PASSENGER") {
    return NextResponse.json({ unread: null } satisfies UnreadAnswer, { status: 401, headers });
  }
  const key = String(session.expiresAt);
  const result = await countUnread(token);
  if (result.kind !== "success") return NextResponse.json({ unread: null, session: key } satisfies UnreadAnswer, { headers });
  const unread = result.data.unread;
  const answer: UnreadAnswer = { unread, session: key };
  if (unread > 0 && new URL(request.url).searchParams.get("latest") === "1") {
    const inbox = await listNotifications(token);
    if (inbox.kind === "success") {
      answer.latest = inbox.data.notifications.filter((item) => !item.read).slice(0, LATEST).map(summary);
    }
  }
  return NextResponse.json(answer, { headers });
}
