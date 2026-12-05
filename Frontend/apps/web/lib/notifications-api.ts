// Server-side access to `notification` (feature 009, contracts/notification-api.yaml). Called only from server code;
// the browser never talks to `notification` directly. Every call has a timeout (5 seconds; 1.5 for the unread number)
// and is never repeated automatically (research P-02, P-10).

import type { ServiceDayType } from "./core-api";

export type TargetKind = "LINE" | "STOP" | "TRIP";
export type Subscription = { kind: TargetKind; targetId: string; label: string; createdAt: string };

export const CHANGE_TYPES = ["DELAY", "CANCELLATION", "DIVERSION", "STOP", "SCHEDULE"] as const;
export type ChangeType = (typeof CHANGE_TYPES)[number];
export type Preference = { changeType: ChangeType; enabled: boolean };

export type Named = { id: string; name: string };

/** What every notification has. */
type Received = { id: number; changeId: string; because: string[]; receivedAt: string; read: boolean; readAt?: string };

/** A disruption, as it was when the passenger was notified. Fields without a value are left out. */
export type DisruptionNotification = Received & {
  type: Exclude<ChangeType, "SCHEDULE">;
  scope: "LINE" | "TRIP" | "STOP";
  line?: Named;
  tripId?: string;
  direction?: Named;
  serviceDate?: string;
  departureAt?: string;
  stops: Named[];
  periodStart: string;
  periodEnd: string;
  delayMinutes?: number;
  notice?: string;
};

/** A new timetable, from its first service day; `endingTrips` are the trips that stop being followed then (FR-024, FR-026). */
export type ScheduleNotification = Received & {
  type: "SCHEDULE";
  line: Named;
  direction: Named;
  serviceDayType: ServiceDayType;
  effectiveFrom: string;
  endingTrips: string[];
};

/** A kind that this version does not know: only what every notification has. */
export type OtherNotification = Received & { type: "OTHER" };

export type Notification = DisruptionNotification | ScheduleNotification | OtherNotification;
export type InboxPage = { notifications: Notification[]; more: boolean };
export type Unread = { unread: number };

/** `refused`: nothing was done, for the reason in `code`. `unavailable`: the result is not known. */
export type NotificationsResult<T> =
  | { kind: "success"; data: T }
  | { kind: "refused"; code: string }
  | { kind: "unauthenticated" }
  | { kind: "forbidden" }
  | { kind: "unavailable" };

export const NOTIFICATIONS_TIMEOUT_MS = 5000;
/** The unread number is an extra of the page, so it waits less. */
export const UNREAD_TIMEOUT_MS = 1500;

const PATHS: Record<TargetKind, string> = { LINE: "lines", STOP: "stops", TRIP: "trips" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isTargetKind(value: unknown): value is TargetKind {
  return value === "LINE" || value === "STOP" || value === "TRIP";
}

export function isChangeType(value: unknown): value is ChangeType {
  return CHANGE_TYPES.includes(value as ChangeType);
}

function isSubscription(value: unknown): value is Subscription {
  return (
    isRecord(value) &&
    isTargetKind(value.kind) &&
    typeof value.targetId === "string" &&
    typeof value.label === "string" &&
    typeof value.createdAt === "string"
  );
}

function isPreference(value: unknown): value is Preference {
  return isRecord(value) && isChangeType(value.changeType) && typeof value.enabled === "boolean";
}

/** The five types, once each, as the contract says. */
function arePreferences(value: unknown): value is Preference[] {
  return (
    Array.isArray(value) &&
    value.length === CHANGE_TYPES.length &&
    value.every(isPreference) &&
    new Set(value.map(({ changeType }) => changeType)).size === CHANGE_TYPES.length
  );
}

const isText = (value: unknown): value is string => typeof value === "string";
const isDate = (value: unknown): value is string => isText(value) && !Number.isNaN(Date.parse(value));
const isWhole = (value: unknown, least: number): value is number => Number.isSafeInteger(value) && (value as number) >= least;
const isNamed = (value: unknown): value is Named => isRecord(value) && isText(value.id) && isText(value.name);
const absentOr = (value: unknown, check: (value: unknown) => boolean) => value === undefined || check(value);

const isDay = (value: unknown): value is string => isDate(value) && /^\d{4}-\d{2}-\d{2}$/.test(value);
const areTexts = (value: unknown): value is string[] => Array.isArray(value) && value.every(isText);

function isReceived(value: unknown): value is Received & Record<string, unknown> {
  return (
    isRecord(value) &&
    isWhole(value.id, 1) &&
    isText(value.changeId) &&
    areTexts(value.because) &&
    isDate(value.receivedAt) &&
    typeof value.read === "boolean"
  );
}

function isScheduleChange(value: Record<string, unknown>): boolean {
  return (
    isNamed(value.line) &&
    isNamed(value.direction) &&
    (value.serviceDayType === "WEEKDAY" || value.serviceDayType === "SATURDAY" || value.serviceDayType === "SUNDAY_OR_HOLIDAY") &&
    isDay(value.effectiveFrom) &&
    areTexts(value.endingTrips)
  );
}

function isDisruption(value: Record<string, unknown>): boolean {
  return (
    (value.scope === "LINE" || value.scope === "TRIP" || value.scope === "STOP") &&
    absentOr(value.line, isNamed) &&
    absentOr(value.tripId, isText) &&
    absentOr(value.direction, isNamed) &&
    absentOr(value.serviceDate, isDate) &&
    absentOr(value.departureAt, isDate) &&
    Array.isArray(value.stops) &&
    value.stops.every(isNamed) &&
    isDate(value.periodStart) &&
    isDate(value.periodEnd) &&
    absentOr(value.delayMinutes, (minutes) => isWhole(minutes, 0)) &&
    absentOr(value.notice, isText)
  );
}

/** `undefined` when it does not follow the contract. */
function readNotification(value: unknown): Notification | undefined {
  if (!isReceived(value) || !isText(value.type) || value.type === "") return undefined;
  if (!isChangeType(value.type)) {
    const { id, changeId, because, receivedAt, read } = value;
    const readAt = isDate(value.readAt) ? value.readAt : undefined;
    return { id, changeId, because, receivedAt, read, ...(readAt ? { readAt } : {}), type: "OTHER" };
  }
  const follows = value.type === "SCHEDULE" ? isScheduleChange(value) : isDisruption(value);
  return follows ? (value as unknown as Notification) : undefined;
}

function readInboxPage(status: number, body: unknown): InboxPage | undefined {
  if (status !== 200 || !isRecord(body) || !Array.isArray(body.notifications) || typeof body.more !== "boolean") return undefined;
  const notifications = body.notifications.map(readNotification);
  return notifications.includes(undefined) ? undefined : { notifications: notifications as Notification[], more: body.more };
}

const isUnread = (value: unknown): value is Unread => isRecord(value) && isWhole(value.unread, 0);

/** `read` gives the data of an answer that follows the contract, and `undefined` for any other. */
async function call<T>(
  token: string,
  path: string,
  read: (status: number, body: unknown) => T | undefined,
  options: { method?: "PUT" | "DELETE" | "POST"; body?: unknown; timeoutMs?: number } = {},
): Promise<NotificationsResult<T>> {
  const headers: Record<string, string> = { Accept: "application/json", Authorization: `Bearer ${token}` };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  // Default: local development, with notification started next to core (8080) and ticketing (8081).
  const base = (process.env.NOTIFICATION_API_URL ?? "http://localhost:8082").replace(/\/+$/, "");
  let status: number;
  let body: unknown;
  try {
    const response = await fetch(`${base}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: AbortSignal.timeout(options.timeoutMs ?? NOTIFICATIONS_TIMEOUT_MS),
    });
    status = response.status;
    body = await response.json().catch(() => undefined);
  } catch {
    return { kind: "unavailable" };
  }
  if (status === 401) return { kind: "unauthenticated" };
  if (status === 403) return { kind: "forbidden" };
  const data = status < 300 ? read(status, body) : undefined;
  if (data !== undefined) return { kind: "success", data };
  if (isRecord(body) && typeof body.code === "string") {
    // With NETWORK_UNAVAILABLE nothing was recorded; any other 5xx leaves the result unknown.
    if ((status >= 400 && status < 500) || body.code === "NETWORK_UNAVAILABLE") return { kind: "refused", code: body.code };
  }
  return { kind: "unavailable" };
}

function ok<T>(check: (value: unknown) => value is T) {
  return (status: number, body: unknown): T | undefined => (status === 200 && check(body) ? body : undefined);
}

const isSubscriptionList = (value: unknown): value is Subscription[] => Array.isArray(value) && value.every(isSubscription);

function address(kind: TargetKind, targetId: string): string {
  return `/api/v1/subscriptions/${PATHS[kind]}/${encodeURIComponent(targetId)}`;
}

/** Active subscriptions of the signed-in passenger, newest first (FR-006). */
export function listSubscriptions(token: string): Promise<NotificationsResult<Subscription[]>> {
  return call(token, "/api/v1/subscriptions", ok(isSubscriptionList));
}

/** Subscribes, or returns the subscription that already existed (FR-001 to FR-004). */
export function subscribe(
  token: string,
  kind: TargetKind,
  targetId: string,
): Promise<NotificationsResult<{ subscription: Subscription; created: boolean }>> {
  return call(
    token,
    address(kind, targetId),
    (status, body) =>
      (status === 200 || status === 201) && isSubscription(body) ? { subscription: body, created: status === 201 } : undefined,
    { method: "PUT" },
  );
}

/** Cancels; safe to repeat (FR-005). */
export function unsubscribe(token: string, kind: TargetKind, targetId: string): Promise<NotificationsResult<null>> {
  return call(token, address(kind, targetId), (status) => (status === 204 ? null : undefined), { method: "DELETE" });
}

/** Whether the passenger wants to hear about each kind of change (FR-007). */
export function getPreferences(token: string): Promise<NotificationsResult<Preference[]>> {
  return call(token, "/api/v1/preferences", ok(arePreferences));
}

export function setPreference(token: string, changeType: ChangeType, enabled: boolean): Promise<NotificationsResult<Preference>> {
  return call(token, `/api/v1/preferences/${changeType}`, ok(isPreference), { method: "PUT", body: { enabled } });
}

/** Notifications of the signed-in passenger, newest first; with `before`, the older ones (FR-015, FR-016). */
export function listNotifications(token: string, before?: string): Promise<NotificationsResult<InboxPage>> {
  return call(token, `/api/v1/notifications${before === undefined ? "" : `?before=${encodeURIComponent(before)}`}`, readInboxPage);
}

/** How many are not read (FR-019). */
export function countUnread(token: string): Promise<NotificationsResult<Unread>> {
  return call(token, "/api/v1/notifications/unread-count", ok(isUnread), { timeoutMs: UNREAD_TIMEOUT_MS });
}

/** Marks those the passenger saw; safe to repeat (FR-017, FR-018). */
export function markRead(token: string, notificationIds: number[]): Promise<NotificationsResult<Unread>> {
  return call(token, "/api/v1/notifications/read", ok(isUnread), { method: "POST", body: { notificationIds } });
}

/** The same call, for the staff history operations of 011 (lib/history-api.ts). */
export { call as callNotification };
