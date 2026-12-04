"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isServiceDayType } from "../../../lib/core-api";
import { isChangeType, isTargetKind, setPreference, subscribe, unsubscribe } from "../../../lib/notifications-api";
import { EXPIRED_SESSION_PATH, SESSION_COOKIE, readSession } from "../../../lib/session";
import { cachedLines, cachedTimetable } from "../../../lib/timetable-cache";
import type { CancelState, FollowState, PreferenceState, TripChoices } from "./state";

const PAGE = "/account/subscriptions";

/** The token of the signed-in passenger; without one, the form goes to the sign-in page. */
async function sessionToken(): Promise<string> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !readSession(token)) redirect(EXPIRED_SESSION_PATH);
  return token;
}

/** Subscribes as the signed-in passenger. `notification` judges the target; repeating is safe (FR-001 to FR-004). */
export async function followAction(_previous: FollowState, form: FormData): Promise<FollowState> {
  const token = await sessionToken();
  const kind = form.get("kind");
  const targetId = form.get("targetId");
  if (!isTargetKind(kind) || typeof targetId !== "string" || targetId === "") return { outcome: "choose" };
  const result = await subscribe(token, kind, targetId);
  if (result.kind === "unauthenticated") redirect(EXPIRED_SESSION_PATH);
  // Whatever happened, the list shows what is recorded now.
  revalidatePath(PAGE);
  switch (result.kind) {
    case "success":
      return { outcome: result.data.created ? "subscribed" : "already", label: result.data.subscription.label };
    case "forbidden":
      return { outcome: "forbidden" };
    case "refused":
      if (result.code === "TARGET_NOT_FOUND") return { outcome: "not-found" };
      if (result.code === "NETWORK_UNAVAILABLE") return { outcome: "network-unavailable" };
      return { outcome: "unknown" };
    default:
      return { outcome: "unknown" };
  }
}

/** Cancels; safe to repeat (FR-005). */
export async function cancelAction(_previous: CancelState, form: FormData): Promise<CancelState> {
  const token = await sessionToken();
  const kind = form.get("kind");
  const targetId = form.get("targetId");
  if (!isTargetKind(kind) || typeof targetId !== "string" || targetId === "") return { outcome: "unknown" };
  const result = await unsubscribe(token, kind, targetId);
  if (result.kind === "unauthenticated") redirect(EXPIRED_SESSION_PATH);
  revalidatePath(PAGE);
  if (result.kind === "success") return { outcome: "cancelled" };
  return { outcome: result.kind === "forbidden" ? "forbidden" : "unknown" };
}

/** Turns a kind of change on or off (FR-007). */
export async function preferenceAction(_previous: PreferenceState, form: FormData): Promise<PreferenceState> {
  const token = await sessionToken();
  const changeType = form.get("changeType");
  const enabled = form.get("enabled");
  if (!isChangeType(changeType) || (enabled !== "true" && enabled !== "false")) return { outcome: "unknown" };
  const result = await setPreference(token, changeType, enabled === "true");
  if (result.kind === "unauthenticated") redirect(EXPIRED_SESSION_PATH);
  revalidatePath(PAGE);
  if (result.kind === "success") return { outcome: "saved" };
  return { outcome: result.kind === "forbidden" ? "forbidden" : "unknown" };
}

/** The trips of a line, direction and kind of day, by departure. Public data of `core`, kept by the web. */
export async function tripChoices(lineId: string, directionId: string, serviceDayType: string): Promise<TripChoices> {
  if (!isServiceDayType(serviceDayType)) return { kind: "unavailable" };
  // Only known lines and directions reach the cache, so an invented one cannot fill it.
  const lines = await cachedLines();
  if (lines.kind !== "success") return { kind: "unavailable" };
  const line = lines.data.find((item) => item.lineId === lineId);
  if (!line?.directions.some((item) => item.directionId === directionId)) return { kind: "unavailable" };
  const timetable = await cachedTimetable(lineId, directionId, serviceDayType);
  if (timetable.kind !== "success") return { kind: "unavailable" };
  const trips = timetable.data.trips
    .filter(({ stops }) => stops.length > 0)
    .map(({ tripId, stops }) => {
      const first = stops[0];
      const nextDay = first.dayOffset > 0 ? " (next day)" : "";
      return {
        tripId,
        order: `${first.dayOffset} ${first.scheduledTime}`,
        text: `${first.scheduledTime}${nextDay} ${first.name} → ${stops[stops.length - 1].name}`,
      };
    })
    .sort((a, b) => a.order.localeCompare(b.order));
  return { kind: "ready", trips: trips.map(({ tripId, text }) => ({ tripId, text })) };
}
