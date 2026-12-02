import { isTicketTypeCode, type PurchaseRequest, type TicketTypeCode } from "../../lib/tickets-api";

/** What the form shows after asking to buy. `unknown`: the answer was lost, so the same request must be repeated. */
export type PurchaseOutcome =
  | { kind: "confirmed"; nextRequestId: string }
  | { kind: "price-changed"; priceCents: number; nextRequestId: string }
  | { kind: "not-on-sale" }
  | { kind: "refused"; nextRequestId: string }
  | { kind: "signed-out" }
  | { kind: "unknown" };

/** A request whose result is not known yet, kept in this tab so that a reload repeats it (P-09, FR-005). */
export type PendingPurchase = { accountId: string; request: PurchaseRequest };

const key = (type: TicketTypeCode) => `metro-purchase:${type}`;

/** The stored text, or `null`; `sessionStorage` may be blocked in some browsers. */
export function readPending(type: TicketTypeCode): string | null {
  try {
    return window.sessionStorage.getItem(key(type));
  } catch {
    return null;
  }
}

export function storePending(pending: PendingPurchase): void {
  try {
    window.sessionStorage.setItem(key(pending.request.ticketType), JSON.stringify(pending));
  } catch {
    // Without storage the purchase still works; only a reload after a lost answer is not covered.
  }
}

export function clearPending(type: TicketTypeCode): void {
  try {
    window.sessionStorage.removeItem(key(type));
  } catch {
    // Nothing was stored.
  }
}

/** The request stored by this account, or `null` for another account or unreadable text. */
export function parsePending(text: string | null, accountId: string): PurchaseRequest | null {
  if (!text) return null;
  try {
    const { accountId: owner, request } = JSON.parse(text) as Partial<PendingPurchase>;
    if (
      owner !== accountId ||
      typeof request?.purchaseRequestId !== "string" ||
      !isTicketTypeCode(request.ticketType) ||
      typeof request.priceCents !== "number"
    ) {
      return null;
    }
    return request;
  } catch {
    return null;
  }
}
