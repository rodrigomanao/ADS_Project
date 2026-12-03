"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { closeDisruption, createDisruption, type FieldError, type NewDisruption } from "../../../lib/disruptions-api";
import type { CloseState, CreateState } from "./state";

const PAGE = "/staff/disruptions";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const LABELS: Record<string, string> = {
  requestId: "Request",
  type: "Type",
  scope: "Scope",
  lineId: "Line",
  tripId: "Trip",
  serviceDate: "Service day",
  stopId: "Stop",
  periodStart: "Start",
  periodEnd: "End",
  delayMinutes: "Delay",
  affectedStopIds: "Affected stops",
  notice: "Notice",
};

/** Only the fields of the chosen type and scope; an empty one is absent and `core` says it is required. */
function requestFrom(requestId: string, form: FormData): NewDisruption {
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" && value !== "" ? value : undefined;
  };
  const type = text("type") ?? "";
  const scope = type === "STOP" ? "STOP" : (text("scope") ?? "");
  const request: NewDisruption = { requestId, type, scope, notice: text("notice") };
  if (scope === "TRIP") {
    request.tripId = text("tripId");
    request.serviceDate = text("serviceDate");
  } else {
    if (scope === "STOP") request.stopId = text("stopId");
    else request.lineId = text("lineId");
    request.periodStart = text("periodStart");
    request.periodEnd = text("periodEnd");
  }
  if (type === "DELAY") {
    const delay = text("delayMinutes");
    request.delayMinutes = delay !== undefined && /^\d{1,9}$/.test(delay) ? Number(delay) : delay;
  }
  if (type === "DIVERSION") {
    request.affectedStopIds = form.getAll("affectedStopIds").filter((stop): stop is string => typeof stop === "string");
  }
  return request;
}

function messages(errors: FieldError[]): Record<string, string> {
  return Object.fromEntries(errors.map(({ field, message }) => [field, `${LABELS[field] ?? field} ${message}.`]));
}

/**
 * Records a disruption as the signed-in staff member. `core` judges every value. The request key is made on this
 * server, never in the browser, which has no such function on plain HTTP.
 */
export async function recordAction(previous: CreateState, form: FormData): Promise<CreateState> {
  const result = await createDisruption(requestFrom(previous.requestId, form));
  // Whatever happened, the list shows what is recorded now.
  revalidatePath(PAGE);
  switch (result.kind) {
    case "created":
    case "repeated":
    case "reused":
      return { requestId: randomUUID(), outcome: result.kind, fieldErrors: {} };
    case "invalid":
      return { requestId: previous.requestId, outcome: "invalid", fieldErrors: messages(result.fieldErrors) };
    default:
      return { requestId: previous.requestId, outcome: result.kind, fieldErrors: {} };
  }
}

/** Closes a disruption; safe to repeat. */
export async function closeAction(_previous: CloseState, form: FormData): Promise<CloseState> {
  const disruptionId = form.get("disruptionId");
  if (typeof disruptionId !== "string" || !UUID.test(disruptionId)) return { outcome: "not-found" };
  const result = await closeDisruption(disruptionId);
  revalidatePath(PAGE);
  return { outcome: result.kind };
}
