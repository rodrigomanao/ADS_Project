// Server-side access to the ticket operations of `ticketing` (feature 006, contracts/tickets-api.yaml). Called only
// from server code; the browser never talks to `ticketing` directly. Every call has a 5-second timeout and is never
// retried automatically: a purchase whose answer was lost is repeated by the passenger with the same request key
// (P-03, P-09).

export type TicketTypeCode = "SINGLE" | "PASS_24H";
export type TicketStatus = "ACTIVE" | "USED" | "EXPIRED";

export type TicketTypeOnSale = {
  code: TicketTypeCode;
  name: string;
  priceCents: number;
  conditions: string;
  validity: "THIRTY_DAYS_FROM_PURCHASE" | "TWENTY_FOUR_HOURS_FROM_FIRST_VALIDATION";
  permittedTrips: "ONE" | "UNLIMITED";
};

export type Ticket = {
  id: string;
  ticketType: TicketTypeCode;
  name: string;
  conditions: string;
  status: TicketStatus;
  pricePaidCents: number;
  purchasedAt: string;
  expiresAt: string | null;
};

/** A type as staff maintain it (FR-012). */
export type StaffTicketType = TicketTypeOnSale & { onSale: boolean; version: number; updatedAt: string };

/** What staff may change; `version` is the one that was read (FR-015). */
export type TicketTypeUpdate = { name: string; priceCents: number; conditions: string; onSale: boolean; version: number };

export type FieldError = { field: string; message: string };

export const VALIDITY_TEXT = {
  THIRTY_DAYS_FROM_PURCHASE: "30 days from purchase",
  TWENTY_FOUR_HOURS_FROM_FIRST_VALIDATION: "24 hours from the first validation",
} as const;
export const TRIPS_TEXT = { ONE: "One journey", UNLIMITED: "Unlimited journeys" } as const;

export type PurchaseRequest = { purchaseRequestId: string; ticketType: TicketTypeCode; priceCents: number };

/** `refused`: nothing was done, for the reason in `code`. `unavailable`: the result is not known. */
export type TicketsResult<T> =
  | { kind: "success"; data: T }
  | { kind: "refused"; code: string; fieldErrors?: FieldError[] }
  | { kind: "unauthenticated" }
  | { kind: "forbidden" }
  | { kind: "unavailable" };

export const TICKETS_TIMEOUT_MS = 5000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isTicketTypeCode(value: unknown): value is TicketTypeCode {
  return value === "SINGLE" || value === "PASS_24H";
}

function isTypeOnSale(value: unknown): value is TicketTypeOnSale {
  return (
    isRecord(value) &&
    isTicketTypeCode(value.code) &&
    typeof value.name === "string" &&
    typeof value.priceCents === "number" &&
    typeof value.conditions === "string" &&
    (value.validity === "THIRTY_DAYS_FROM_PURCHASE" || value.validity === "TWENTY_FOUR_HOURS_FROM_FIRST_VALIDATION") &&
    (value.permittedTrips === "ONE" || value.permittedTrips === "UNLIMITED")
  );
}

function isStaffType(value: unknown): value is StaffTicketType {
  if (!isRecord(value)) return false;
  const { onSale, version, updatedAt } = value;
  return (
    isTypeOnSale(value) &&
    typeof onSale === "boolean" &&
    typeof version === "number" &&
    typeof updatedAt === "string"
  );
}

function fieldErrorsOf(value: unknown): FieldError[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter(
    (item): item is FieldError => isRecord(item) && typeof item.field === "string" && typeof item.message === "string",
  );
}

function isTicket(value: unknown): value is Ticket {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    isTicketTypeCode(value.ticketType) &&
    typeof value.name === "string" &&
    typeof value.conditions === "string" &&
    (value.status === "ACTIVE" || value.status === "USED" || value.status === "EXPIRED") &&
    typeof value.pricePaidCents === "number" &&
    typeof value.purchasedAt === "string" &&
    (value.expiresAt === null || typeof value.expiresAt === "string")
  );
}

function listOf<T>(check: (value: unknown) => value is T) {
  return (value: unknown): value is T[] => Array.isArray(value) && value.every(check);
}

/** One call to `ticketing` with the session token; shared by the validation operations of feature 007. */
export async function call<T>(
  path: string,
  check: (value: unknown) => value is T,
  options: { token?: string; body?: unknown; method?: "PUT" } = {},
): Promise<TicketsResult<T>> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  // Default: local development, with ticketing started next to core (8080) on port 8081.
  const base = (process.env.TICKETING_API_URL ?? "http://localhost:8081").replace(/\/+$/, "");
  let status: number;
  let body: unknown;
  try {
    const response = await fetch(`${base}${path}`, {
      method: options.method ?? (options.body === undefined ? "GET" : "POST"),
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: AbortSignal.timeout(TICKETS_TIMEOUT_MS),
    });
    status = response.status;
    body = await response.json().catch(() => undefined);
  } catch {
    return { kind: "unavailable" };
  }
  if (status === 401) return { kind: "unauthenticated" };
  if (status === 403) return { kind: "forbidden" };
  if ((status === 200 || status === 201) && check(body)) return { kind: "success", data: body };
  if (status >= 400 && status < 500 && isRecord(body) && typeof body.code === "string") {
    return { kind: "refused", code: body.code, fieldErrors: fieldErrorsOf(body.fieldErrors) };
  }
  return { kind: "unavailable" };
}

/** Types on sale; public (FR-002). */
export function listTypesOnSale(): Promise<TicketsResult<TicketTypeOnSale[]>> {
  return call("/api/v1/ticket-types", listOf(isTypeOnSale));
}

/** Buys one ticket, or returns the ticket the same request already bought (FR-003 to FR-008). */
export function buyTicket(token: string, request: PurchaseRequest): Promise<TicketsResult<Ticket>> {
  return call("/api/v1/tickets", isTicket, { token, body: request });
}

/** All tickets of the signed-in passenger, newest first (FR-009, FR-010). */
export function listOwnTickets(token: string): Promise<TicketsResult<Ticket[]>> {
  return call("/api/v1/tickets", listOf(isTicket), { token });
}

/** Both types, on sale or not; staff only (FR-012). */
export function listAllTypes(token: string): Promise<TicketsResult<StaffTicketType[]>> {
  return call("/api/v1/staff/ticket-types", listOf(isStaffType), { token });
}

/** Changes a type; refused with TICKET_TYPE_CHANGED when its version is outdated (FR-013 to FR-015). */
export function updateTicketType(
  token: string,
  code: TicketTypeCode,
  update: TicketTypeUpdate,
): Promise<TicketsResult<StaffTicketType>> {
  return call(`/api/v1/staff/ticket-types/${code}`, isStaffType, { token, body: update, method: "PUT" });
}

/** Cents as euros, for example `1.50 €`. */
export function formatPrice(cents: number): string {
  return `${(cents / 100).toFixed(2)} €`;
}

/** Euros typed by a person, as cents; `null` unless a positive-looking number with at most two decimals (FR-014). */
export function parsePrice(text: string): number | null {
  const match = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  return match ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0")) : null;
}
