"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { markRead } from "../../../lib/notifications-api";
import { EXPIRED_SESSION_PATH, SESSION_COOKIE, readSession } from "../../../lib/session";
import { isNotificationId, type MarkState } from "./state";

/** The most the operation accepts (notification-api.yaml). */
const MOST = 100;

/** Marks what the passenger was shown; what arrived meanwhile stays unread. Safe to repeat (FR-017, FR-018). */
export async function markReadAction(_previous: MarkState, form: FormData): Promise<MarkState> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !readSession(token)) redirect(EXPIRED_SESSION_PATH);
  const ids = form.getAll("notificationId");
  if (ids.length < 1 || ids.length > MOST || !ids.every(isNotificationId)) return { outcome: "unknown" };
  const result = await markRead(token, ids.map(Number));
  if (result.kind === "unauthenticated") redirect(EXPIRED_SESSION_PATH);
  // Whatever happened, the pages show what is recorded now.
  revalidatePath("/account/notifications");
  revalidatePath("/account");
  if (result.kind === "success") return { outcome: "read" };
  return { outcome: result.kind === "forbidden" ? "forbidden" : "unknown" };
}
