// Server-side access to the history operations of feature 011 (contracts/history-api.yaml). Each part is answered by
// the service that owns its records (research H-01), so one part can be unavailable while the others answer (FR-015).
// Same timeouts and no automatic retry as the helpers it reuses.

import type { ServiceDayType } from "./core-api";
import type { Disruption } from "./disruptions-api";
import { callNotification, type NotificationsResult, type TargetKind } from "./notifications-api";
import { callCoreAsUser, isNextRedirect } from "./session";
import { call, isTicketTypeCode, type TicketStatus, type TicketTypeCode, type TicketsResult } from "./tickets-api";
import { isDecision, type ValidationDecision, type ValidationResult } from "./validations-api";

/** One change of a ticket's state; `derived` for EXPIRED, which is not stored (research H-06). */
export type StateChange = { status: TicketStatus; at: string; derived: boolean };

export type TicketHistory = {
  id: string;
  ticketType: TicketTypeCode;
  name: string;
  pricePaidCents: number;
  purchasedAt: string;
  expiresAt: string | null;
  status: TicketStatus;
  stateChanges: StateChange[];
};

export type ValidationPage = { records: ValidationDecision[]; before: string | null };
export type ValidationHistory = ValidationPage & { from: string; to: string; accepted: number; refused: number };

export type StaffTicket = {
  ticketId: string;
  ticketType: TicketTypeCode;
  name: string;
  pricePaidCents: number;
  status: TicketStatus;
  purchasedAt: string;
  expiresAt: string | null;
  stateChanges: StateChange[];
  attempts: ValidationDecision[];
};

export type TimetableVersion = {
  timetableVersionId: string;
  lineId: string;
  directionId: string;
  serviceDayType: ServiceDayType;
  effectiveFrom: string;
  effectiveTo: string | null;
  sourceDocumentName: string | null;
  sourceUrl: string | null;
  retrievedAt: string | null;
  inEffect: boolean;
};

export type TimetableVersionDetail = TimetableVersion & {
  trips: { tripId: string; stops: { stopId: string; name: string; scheduledTime: string; dayOffset: number }[] }[];
};

/** A processed change, as counts only (C-02); `summary` is what passengers were told, or null when nobody was. */
export type ChangeRecord = {
  changeId: string;
  kind: "DISRUPTION" | "SCHEDULE";
  processedAt: string;
  summary: Record<string, unknown> | null;
  notified: number;
  read: number;
};

export type SubscriptionCounts = {
  kind: TargetKind;
  targetId: string;
  active: number;
  cancelled: number;
  days: { date: string; created: number; cancelled: number }[];
};

/** Answers of `core`, which has its own session handling. */
export type CoreHistoryResult<T> =
  | { kind: "success"; data: T }
  | { kind: "refused"; code: string }
  | { kind: "not-found" }
  | { kind: "forbidden" }
  | { kind: "unavailable" };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isText = (value: unknown): value is string => typeof value === "string";
const isTextOrNull = (value: unknown) => value === null || value === undefined || typeof value === "string";
const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const isStatus = (value: unknown): value is TicketStatus => value === "ACTIVE" || value === "USED" || value === "EXPIRED";

function isStateChange(value: unknown): value is StateChange {
  return isRecord(value) && isStatus(value.status) && isText(value.at) && typeof value.derived === "boolean";
}

function isTicketHistory(value: unknown): value is TicketHistory {
  return (
    isRecord(value) &&
    isText(value.id) &&
    isTicketTypeCode(value.ticketType) &&
    isText(value.name) &&
    isCount(value.pricePaidCents) &&
    isText(value.purchasedAt) &&
    isTextOrNull(value.expiresAt) &&
    isStatus(value.status) &&
    Array.isArray(value.stateChanges) &&
    value.stateChanges.every(isStateChange)
  );
}

function isPage(value: unknown): value is ValidationPage {
  return isRecord(value) && Array.isArray(value.records) && value.records.every(isDecision) && isTextOrNull(value.before);
}

function isHistory(value: unknown): value is ValidationHistory {
  if (!isPage(value)) return false;
  const page = value as unknown as Record<string, unknown>;
  return isText(page.from) && isText(page.to) && isCount(page.accepted) && isCount(page.refused);
}

function isStaffTicket(value: unknown): value is StaffTicket {
  return (
    isRecord(value) &&
    isText(value.ticketId) &&
    isTicketTypeCode(value.ticketType) &&
    isText(value.name) &&
    isCount(value.pricePaidCents) &&
    isStatus(value.status) &&
    isText(value.purchasedAt) &&
    isTextOrNull(value.expiresAt) &&
    Array.isArray(value.stateChanges) &&
    value.stateChanges.every(isStateChange) &&
    Array.isArray(value.attempts) &&
    value.attempts.every(isDecision)
  );
}

function isVersion(value: unknown): value is TimetableVersion {
  return (
    isRecord(value) &&
    isText(value.timetableVersionId) &&
    isText(value.lineId) &&
    isText(value.directionId) &&
    isText(value.serviceDayType) &&
    isText(value.effectiveFrom) &&
    [value.effectiveTo, value.sourceDocumentName, value.sourceUrl, value.retrievedAt].every(isTextOrNull) &&
    typeof value.inEffect === "boolean"
  );
}

function isVersionDetail(value: unknown): value is TimetableVersionDetail {
  return isVersion(value) && Array.isArray((value as Record<string, unknown>).trips);
}

function isChange(value: unknown): value is ChangeRecord {
  return (
    isRecord(value) &&
    isText(value.changeId) &&
    (value.kind === "DISRUPTION" || value.kind === "SCHEDULE") &&
    isText(value.processedAt) &&
    (value.summary === null || isRecord(value.summary)) &&
    isCount(value.notified) &&
    isCount(value.read)
  );
}

function isCounts(value: unknown): value is SubscriptionCounts {
  return (
    isRecord(value) &&
    isText(value.targetId) &&
    isCount(value.active) &&
    isCount(value.cancelled) &&
    Array.isArray(value.days) &&
    value.days.every((day) => isRecord(day) && isText(day.date) && isCount(day.created) && isCount(day.cancelled))
  );
}

const listOf =
  <T,>(check: (value: unknown) => value is T) =>
  (value: unknown): value is T[] =>
    Array.isArray(value) && value.every(check);

function query(values: Record<string, string | undefined>): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) if (value) params.set(name, value);
  const text = params.toString();
  return text ? `?${text}` : "";
}

// ---------------------------------------------------------------- passenger, ticketing

/** The signed-in passenger's tickets with their changes of state (FR-010). */
export function listOwnTicketHistory(token: string): Promise<TicketsResult<TicketHistory[]>> {
  return call("/api/v1/history/tickets", listOf(isTicketHistory), { token });
}

/** The signed-in passenger's attempts, accepted and refused (FR-011, C-01). */
export function listOwnValidations(token: string, before?: string): Promise<TicketsResult<ValidationPage>> {
  return call(`/api/v1/history/validations${query({ before })}`, isPage, { token });
}

// ---------------------------------------------------------------- staff, ticketing

export type ValidationFilter = {
  from: string;
  to: string;
  lineId?: string;
  tripId?: string;
  ticketId?: string;
  result?: ValidationResult;
  before?: string;
};

/** Attempts of a period, newest first, with totals (FR-001 to FR-004). */
export function listValidationHistory(token: string, filter: ValidationFilter): Promise<TicketsResult<ValidationHistory>> {
  return call(`/api/v1/staff/history/validations${query(filter)}`, isHistory, { token });
}

/** One ticket with its price, changes of state and attempts (FR-005). */
export function getStaffTicket(token: string, ticketId: string): Promise<TicketsResult<StaffTicket>> {
  return call(`/api/v1/staff/tickets/${encodeURIComponent(ticketId)}`, isStaffTicket, { token });
}

// ---------------------------------------------------------------- staff, core

async function coreGet<T>(path: string, check: (value: unknown) => value is T): Promise<CoreHistoryResult<T>> {
  try {
    const answer = await callCoreAsUser<unknown>(path, { method: "GET" });
    if (answer.status === 200 && check(answer.body)) return { kind: "success", data: answer.body };
    if (answer.status === 403) return { kind: "forbidden" };
    if (answer.status === 404) return { kind: "not-found" };
    if (answer.status === 400 && isRecord(answer.body) && isText(answer.body.code)) {
      return { kind: "refused", code: answer.body.code };
    }
    return { kind: "unavailable" };
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    return { kind: "unavailable" };
  }
}

const isDisruptionList = (value: unknown): value is Disruption[] =>
  Array.isArray(value) && value.every((item) => isRecord(item) && isText(item.disruptionId) && isText(item.state));

/** Disruptions whose period overlaps the period, or recorded or closed in it (FR-006). */
export function listDisruptionHistory(from: string, to: string): Promise<CoreHistoryResult<Disruption[]>> {
  return coreGet(`/api/v1/disruptions${query({ from, to })}`, isDisruptionList);
}

function versionsPath(lineId: string, directionId: string, day: ServiceDayType): string {
  return `/api/v2/staff/lines/${encodeURIComponent(lineId)}/directions/${encodeURIComponent(directionId)}/timetables/${day}/versions`;
}

/** Every timetable version of a line, direction and kind of day, newest first (FR-009). */
export function listTimetableVersions(
  lineId: string,
  directionId: string,
  day: ServiceDayType,
): Promise<CoreHistoryResult<TimetableVersion[]>> {
  return coreGet(versionsPath(lineId, directionId, day), listOf(isVersion));
}

/** One version with its trips, as it was (FR-009). */
export function getTimetableVersion(
  lineId: string,
  directionId: string,
  day: ServiceDayType,
  versionId: string,
): Promise<CoreHistoryResult<TimetableVersionDetail>> {
  return coreGet(`${versionsPath(lineId, directionId, day)}/${encodeURIComponent(versionId)}`, isVersionDetail);
}

// ---------------------------------------------------------------- staff, notification

function ok<T>(check: (value: unknown) => value is T) {
  return (status: number, body: unknown): T | undefined => (status === 200 && check(body) ? body : undefined);
}

const isChangePage = (value: unknown): value is { records: ChangeRecord[]; before: string | null } =>
  isRecord(value) && Array.isArray(value.records) && value.records.every(isChange) && isTextOrNull(value.before);

/** Processed changes of a period, with how many were notified and have read (FR-008). */
export function listProcessedChanges(
  token: string,
  from: string,
  to: string,
  before?: string,
): Promise<NotificationsResult<{ records: ChangeRecord[]; before: string | null }>> {
  return callNotification(token, `/api/v1/staff/history/changes${query({ from, to, before })}`, ok(isChangePage));
}

/** Subscription counts of a line, stop or trip (FR-007). */
export function getSubscriptionCounts(
  token: string,
  kind: TargetKind,
  targetId: string,
  from: string,
  to: string,
): Promise<NotificationsResult<SubscriptionCounts>> {
  return callNotification(
    token,
    `/api/v1/staff/history/subscriptions${query({ kind, targetId, from, to })}`,
    ok(isCounts),
  );
}
