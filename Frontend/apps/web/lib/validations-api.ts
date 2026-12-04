// Server-side access to the validation operations of `ticketing` (feature 007, contracts/validation-api.yaml). Called
// only from server code, through the same helper as the ticket operations: 5-second timeout, never retried
// automatically. A validation whose answer was lost is repeated by the passenger with the same attempt identifier
// (FR-005, research V-11).
import { call, isTicketTypeCode, type TicketStatus, type TicketTypeCode, type TicketsResult } from "./tickets-api";

export type ValidationResult = "ACCEPTED" | "REFUSED";

export const REASONS = [
  "TICKET_NOT_FOUND",
  "TRIP_CHECK_UNAVAILABLE",
  "TRIP_NOT_SCHEDULED",
  "STOP_NOT_ON_TRIP",
  "TICKET_USED",
  "TICKET_EXPIRED",
  "ALREADY_VALIDATED_ON_TRIP",
] as const;
export type Reason = (typeof REASONS)[number];

/** Why a ticket was refused, in words for passengers and staff (FR-002). */
export const REASON_TEXT: Record<Reason, string> = {
  TICKET_NOT_FOUND: "This ticket was not found in your account.",
  TRIP_CHECK_UNAVAILABLE: "The trip cannot be checked right now. Your ticket was not used; please try again.",
  TRIP_NOT_SCHEDULED: "This trip is not scheduled today on that line and direction.",
  STOP_NOT_ON_TRIP: "This trip does not serve that stop.",
  TICKET_USED: "This ticket was already used.",
  TICKET_EXPIRED: "This ticket has expired.",
  ALREADY_VALIDATED_ON_TRIP: "This ticket was already validated on this trip.",
};

export type ValidationRequest = {
  validationRequestId: string;
  ticketId: string;
  lineId: string;
  directionId: string;
  tripId: string;
  stopId: string;
};

export type ValidationDecision = {
  id: string;
  validationRequestId: string;
  ticketId: string;
  ticketType: TicketTypeCode | null;
  lineId: string;
  directionId: string;
  tripId: string;
  stopId: string;
  serviceDate: string;
  result: ValidationResult;
  reason: Reason | null;
  decidedAt: string;
  ticketExpiresAt: string | null;
};

export type ValidationActivity = {
  serviceDate: string;
  accepted: number;
  refused: number;
  truncated: boolean;
  attempts: ValidationDecision[];
};

export type TicketUsage = {
  ticketId: string;
  ticketType: TicketTypeCode;
  status: TicketStatus;
  purchasedAt: string;
  expiresAt: string | null;
  attempts: ValidationDecision[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isReason(value: unknown): value is Reason {
  return typeof value === "string" && (REASONS as readonly string[]).includes(value);
}

const optionalTime = (value: unknown) => value === null || value === undefined || typeof value === "string";

export function isDecision(value: unknown): value is ValidationDecision {
  return (
    isRecord(value) &&
    ["id", "validationRequestId", "ticketId", "lineId", "directionId", "tripId", "stopId", "serviceDate", "decidedAt"].every(
      (field) => typeof value[field] === "string",
    ) &&
    (value.ticketType === null || isTicketTypeCode(value.ticketType)) &&
    ((value.result === "ACCEPTED" && value.reason === null) || (value.result === "REFUSED" && isReason(value.reason))) &&
    optionalTime(value.ticketExpiresAt)
  );
}

function isActivity(value: unknown): value is ValidationActivity {
  return (
    isRecord(value) &&
    typeof value.serviceDate === "string" &&
    typeof value.accepted === "number" &&
    typeof value.refused === "number" &&
    typeof value.truncated === "boolean" &&
    Array.isArray(value.attempts) &&
    value.attempts.every(isDecision)
  );
}

function isUsage(value: unknown): value is TicketUsage {
  return (
    isRecord(value) &&
    typeof value.ticketId === "string" &&
    isTicketTypeCode(value.ticketType) &&
    (value.status === "ACTIVE" || value.status === "USED" || value.status === "EXPIRED") &&
    typeof value.purchasedAt === "string" &&
    optionalTime(value.expiresAt) &&
    Array.isArray(value.attempts) &&
    value.attempts.every(isDecision)
  );
}

/** Validates one of the passenger's tickets; the same attempt identifier always gets its first decision (FR-005). */
export function validateTicket(token: string, request: ValidationRequest): Promise<TicketsResult<ValidationDecision>> {
  return call("/api/v1/validations", isDecision, { token, body: request });
}

export type ActivityFilter = { serviceDate: string; lineId?: string; tripId?: string; result?: ValidationResult };

/** The attempts of a service day for staff, newest first, with totals (FR-011). */
export function listValidationActivity(token: string, filter: ActivityFilter): Promise<TicketsResult<ValidationActivity>> {
  const query = new URLSearchParams({ serviceDate: filter.serviceDate });
  if (filter.lineId) query.set("lineId", filter.lineId);
  if (filter.tripId) query.set("tripId", filter.tripId);
  if (filter.result) query.set("result", filter.result);
  return call(`/api/v1/staff/validations?${query}`, isActivity, { token });
}

/** One ticket and its attempts, for staff (FR-012). */
export function getTicketUsage(token: string, ticketId: string): Promise<TicketsResult<TicketUsage>> {
  return call(`/api/v1/staff/tickets/${encodeURIComponent(ticketId)}`, isUsage, { token });
}
