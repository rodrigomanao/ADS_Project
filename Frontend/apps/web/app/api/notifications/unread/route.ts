import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { countUnread } from "../../../../lib/notifications-api";
import { readSession, SESSION_COOKIE } from "../../../../lib/session";

export const dynamic = "force-dynamic";

/** What the header's bell shows: the number, or `null` when it is not known or there is no passenger. */
export type UnreadAnswer = { unread: number | null };

/**
 * The passenger's number of unread notifications, for the bell in the header (2026-12-04, @rodrigomanao; feature
 * 009 FR-019). The header is part of the layout, which Next.js keeps across pages, so the bell asks for the number
 * again on each page instead of reading it once on the server. Only for a passenger session; `notification` checks
 * the token again (TD-01). When it does not answer, the bell shows no number and nothing else fails.
 */
export async function GET() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = readSession(token);
  const none = (status = 200) => NextResponse.json({ unread: null } satisfies UnreadAnswer, { status, headers: { "Cache-Control": "no-store" } });
  if (!token || !session || session.profile !== "PASSENGER") return none(401);
  const result = await countUnread(token);
  if (result.kind !== "success") return none();
  return NextResponse.json({ unread: result.data.unread } satisfies UnreadAnswer, { headers: { "Cache-Control": "no-store" } });
}
