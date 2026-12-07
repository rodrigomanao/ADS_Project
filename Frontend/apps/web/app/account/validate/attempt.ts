import type { TicketTypeCode } from "../../../lib/tickets-api";
import type { ValidationDecision, ValidationRequest } from "../../../lib/validations-api";

/** A trip of today that the validator offers: its departure and its stops in order. */
export type OfferedTrip = { tripId: string; departure: string; stops: { stopId: string; name: string; time: string }[] };

export type TripsOutcome = { kind: "trips"; serviceDate: string; trips: OfferedTrip[] } | { kind: "unavailable" };

/**
 * What the validator shows after an attempt. `decided`: accepted or refused, with its reason (FR-002). `unknown`: the
 * answer was lost, so the same attempt must be sent again (FR-005). `invalid`: the request itself was refused.
 */
export type ValidationOutcome =
  | { kind: "decided"; decision: ValidationDecision; nextRequestId: string }
  | { kind: "invalid"; nextRequestId: string }
  | { kind: "signed-out" }
  | { kind: "unknown" };

/** A ticket the passenger can validate. */
/** `ticketType` gives the ticket its colour in the pickers (2026-12-04); left out, the ticket shows in ink. */
export type ValidatorTicket = { id: string; name: string; expiresAt: string | null; ticketType?: TicketTypeCode };

/**
 * Who is looking: a passenger with their active tickets and a first attempt identifier (created on the server, 006
 * P-09), a visitor, or staff (who do not validate).
 */
export type Viewer =
  | { kind: "passenger"; accountId: string; tickets: ValidatorTicket[]; firstRequestId: string }
  | { kind: "visitor" }
  | { kind: "staff" };

/** An attempt whose result is not known yet, kept in this tab so that it can be sent again unchanged. */
export type PendingValidation = { accountId: string; request: ValidationRequest };

const KEY = "metro-validation";

export function readPendingValidation(): string | null {
  try {
    return window.sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function storePendingValidation(pending: PendingValidation): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(pending));
  } catch {
    // Without storage the validation still works; only a reload after a lost answer is not covered.
  }
}

export function clearPendingValidation(): void {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}

/** The stored attempt of this account, or `null` for another account or unreadable text. */
export function parsePendingValidation(text: string | null, accountId: string): ValidationRequest | null {
  if (!text) return null;
  try {
    const { accountId: owner, request } = JSON.parse(text) as Partial<PendingValidation>;
    const fields = ["validationRequestId", "ticketId", "lineId", "directionId", "tripId", "stopId"] as const;
    if (owner !== accountId || !request || !fields.every((field) => typeof request[field] === "string")) return null;
    return request;
  } catch {
    return null;
  }
}
