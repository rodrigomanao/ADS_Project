// Server-side access to `core`'s disruptions API (feature 004, contracts/disruptions-api.yaml; P-09). Called only
// from server code. Staff calls use the user's session, 5 seconds and no retry: a repetition is the user's choice,
// with the same request key.

import type { Effects, KnownDisruption, StopEffect, TripEffect } from "./disruption-effects";
import { callCoreAsUser, isNextRedirect, type ApiError, type ServiceResponse } from "./session";

export const DISRUPTION_TYPES = ["DELAY", "CANCELLATION", "DIVERSION", "STOP"] as const;
export const DISRUPTION_SCOPES = ["LINE", "TRIP", "STOP"] as const;
const STATES = ["UPCOMING", "ACTIVE", "ENDED", "CLOSED"] as const;

export type DisruptionType = (typeof DISRUPTION_TYPES)[number];
export type DisruptionScope = (typeof DISRUPTION_SCOPES)[number];
export type DisruptionState = (typeof STATES)[number];

/** A disruption as staff see it. */
export type Disruption = {
  disruptionId: string;
  type: DisruptionType;
  scope: DisruptionScope;
  lineId: string | null;
  tripId: string | null;
  serviceDate: string | null;
  stopId: string | null;
  periodStart: string;
  periodEnd: string;
  delayMinutes: number | null;
  affectedStopIds: string[];
  notice: string | null;
  state: DisruptionState;
  createdBy: string;
  createdAt: string;
  closedBy: string | null;
  closedAt: string | null;
};

/** A request as the form sends it; `core` judges every value, so wrong ones travel as written. */
export type NewDisruption = {
  requestId: string;
  type: string;
  scope: string;
  lineId?: string;
  tripId?: string;
  serviceDate?: string;
  stopId?: string;
  periodStart?: string;
  periodEnd?: string;
  delayMinutes?: number | string;
  affectedStopIds?: string[];
  notice?: string;
};

export type FieldError = { field: string; message: string };

/** "unknown": no readable answer, so the disruption may or may not have been recorded. */
export type CreateResult =
  | { kind: "created" | "repeated"; disruption: Disruption }
  | { kind: "invalid"; fieldErrors: FieldError[] }
  | { kind: "reused" }
  | { kind: "forbidden" }
  | { kind: "unknown" };

export type CloseResult =
  | { kind: "closed"; disruption: Disruption }
  | { kind: "ended" }
  | { kind: "not-found" }
  | { kind: "forbidden" }
  | { kind: "unknown" };

export type ListResult =
  | { kind: "success"; disruptions: Disruption[] }
  | { kind: "forbidden" }
  | { kind: "unavailable" };

const PATH = "/api/v1/disruptions";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isTextOrNull(value: unknown): boolean {
  return value === null || typeof value === "string";
}

function isDisruption(value: unknown): value is Disruption {
  return (
    isRecord(value) &&
    typeof value.disruptionId === "string" &&
    DISRUPTION_TYPES.includes(value.type as DisruptionType) &&
    DISRUPTION_SCOPES.includes(value.scope as DisruptionScope) &&
    STATES.includes(value.state as DisruptionState) &&
    [value.lineId, value.tripId, value.serviceDate, value.stopId, value.notice, value.closedBy, value.closedAt].every(isTextOrNull) &&
    [value.periodStart, value.periodEnd, value.createdAt].every((time) => typeof time === "string" && !Number.isNaN(Date.parse(time))) &&
    (value.delayMinutes === null || typeof value.delayMinutes === "number") &&
    Array.isArray(value.affectedStopIds) &&
    value.affectedStopIds.every((stop) => typeof stop === "string") &&
    typeof value.createdBy === "string"
  );
}

/** The answer of `core`, or `null` when there was none; an ended session goes to the sign-in page. */
async function call(path: string, init: { method: string; body?: unknown }): Promise<ServiceResponse<unknown> | null> {
  try {
    return await callCoreAsUser<unknown>(path, init);
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    console.error("Core did not answer a disruption request.");
    return null;
  }
}

function errorOf(answer: ServiceResponse<unknown>): Partial<ApiError> {
  return isRecord(answer.body) ? (answer.body as Partial<ApiError>) : {};
}

export async function createDisruption(request: NewDisruption): Promise<CreateResult> {
  const answer = await call(PATH, { method: "POST", body: request });
  if (!answer) return { kind: "unknown" };
  if ((answer.status === 201 || answer.status === 200) && isDisruption(answer.body)) {
    return { kind: answer.status === 201 ? "created" : "repeated", disruption: answer.body };
  }
  if (answer.status === 400) {
    const errors = errorOf(answer).fieldErrors;
    return { kind: "invalid", fieldErrors: Array.isArray(errors) ? errors : [] };
  }
  if (answer.status === 403) return { kind: "forbidden" };
  if (answer.status === 409 && errorOf(answer).code === "DISRUPTION_REQUEST_REUSED") return { kind: "reused" };
  return { kind: "unknown" };
}

export async function closeDisruption(disruptionId: string): Promise<CloseResult> {
  const answer = await call(`${PATH}/${encodeURIComponent(disruptionId)}/closure`, { method: "POST" });
  if (!answer) return { kind: "unknown" };
  if (answer.status === 200 && isDisruption(answer.body)) return { kind: "closed", disruption: answer.body };
  if (answer.status === 403) return { kind: "forbidden" };
  if (answer.status === 404) return { kind: "not-found" };
  if (answer.status === 409 && errorOf(answer).code === "DISRUPTION_ENDED") return { kind: "ended" };
  return { kind: "unknown" };
}

export async function listDisruptions(): Promise<ListResult> {
  const answer = await call(PATH, { method: "GET" });
  if (answer?.status === 403) return { kind: "forbidden" };
  if (answer?.status === 200 && Array.isArray(answer.body) && answer.body.every(isDisruption)) {
    return { kind: "success", disruptions: answer.body };
  }
  return { kind: "unavailable" };
}

const EFFECTS_TIMEOUT_MS = 1500;

function isTexts(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isInstant(value: unknown): boolean {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

function isKnown(value: unknown): value is KnownDisruption {
  return (
    isRecord(value) &&
    typeof value.disruptionId === "string" &&
    typeof value.type === "string" &&
    isInstant(value.periodStart) &&
    isInstant(value.periodEnd) &&
    isTextOrNull(value.notice)
  );
}

function isTripEffect(value: unknown): value is TripEffect {
  return (
    isRecord(value) &&
    typeof value.tripId === "string" &&
    typeof value.cancelled === "boolean" &&
    (value.delayMinutes === null || typeof value.delayMinutes === "number") &&
    isTexts(value.notServedStopIds) &&
    isTexts(value.disruptionIds)
  );
}

function isStopEffect(value: unknown): value is StopEffect {
  return (
    isRecord(value) &&
    typeof value.stopId === "string" &&
    isTextOrNull(value.lineId) &&
    isInstant(value.until) &&
    isTexts(value.disruptionIds)
  );
}

function isEffects(value: unknown, serviceDate: string): value is Effects {
  return (
    isRecord(value) &&
    value.serviceDate === serviceDate &&
    Array.isArray(value.disruptions) &&
    value.disruptions.every(isKnown) &&
    Array.isArray(value.trips) &&
    value.trips.every(isTripEffect) &&
    Array.isArray(value.stops) &&
    value.stops.every(isStopEffect)
  );
}

/**
 * What disruptions change on today's or yesterday's service day; public. Never cached, so that a change is in the
 * next consultation (FR-017). `null` when it cannot be known: pages then show the schedule and say so (FR-019).
 */
export async function getDisruptionEffects(serviceDate: string): Promise<Effects | null> {
  const baseUrl = (process.env.CORE_API_URL ?? "http://localhost:8080").replace(/\/+$/, "");
  try {
    const response = await fetch(`${baseUrl}${PATH}/effects?${new URLSearchParams({ serviceDate })}`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(EFFECTS_TIMEOUT_MS),
    });
    const body: unknown = response.status === 200 ? await response.json() : null;
    if (isEffects(body, serviceDate)) return body;
  } catch {
    // Said below.
  }
  console.error("Core did not answer the effects of disruptions.");
  return null;
}
