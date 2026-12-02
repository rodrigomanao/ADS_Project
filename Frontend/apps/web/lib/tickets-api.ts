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

export type PurchaseRequest = { purchaseRequestId: string; ticketType: TicketTypeCode; priceCents: number };

/** `refused`: nothing was done, for the reason in `code`. `unavailable`: the result is not known. */
export type TicketsResult<T> =
  | { kind: "success"; data: T }
  | { kind: "refused"; code: string }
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

async function call<T>(
  path: string,
  check: (value: unknown) => value is T,
  options: { token?: string; body?: unknown } = {},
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
      method: options.body === undefined ? "GET" : "POST",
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
    return { kind: "refused", code: body.code };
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

/** Cents as euros, for example `1.50 €`. */
export function formatPrice(cents: number): string {
  return `${(cents / 100).toFixed(2)} €`;
}

/** Euros typed by a person, as cents; `null` unless a positive-looking number with at most two decimals (FR-014). */
export function parsePrice(text: string): number | null {
  const match = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  return match ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0")) : null;
}
