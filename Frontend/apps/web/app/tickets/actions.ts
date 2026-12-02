"use server";

import { cookies } from "next/headers";
import { SESSION_COOKIE, readSession } from "../../lib/session";
import { buyTicket, isTicketTypeCode, listTypesOnSale, type PurchaseRequest } from "../../lib/tickets-api";
import type { PurchaseOutcome } from "./purchase";

/**
 * Buys one ticket for the signed-in passenger (FR-003 to FR-008). `ticketing` decides everything; this only adds
 * the token and translates the answer. Keys of later purchases are created here because browsers have no
 * `crypto.randomUUID()` on plain HTTP pages (P-09).
 */
export async function purchase(request: PurchaseRequest): Promise<PurchaseOutcome> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !readSession(token)) return { kind: "signed-out" };
  if (!isTicketTypeCode(request?.ticketType)) return { kind: "refused", nextRequestId: crypto.randomUUID() };

  const result = await buyTicket(token, {
    purchaseRequestId: String(request.purchaseRequestId),
    ticketType: request.ticketType,
    priceCents: Number(request.priceCents),
  });
  switch (result.kind) {
    case "success":
      return { kind: "confirmed", nextRequestId: crypto.randomUUID() };
    case "unauthenticated":
    case "forbidden":
      return { kind: "signed-out" };
    case "unavailable":
      return { kind: "unknown" };
    case "refused": {
      if (result.code === "TICKET_TYPE_NOT_ON_SALE") return { kind: "not-on-sale" };
      if (result.code === "PRICE_CHANGED") {
        const types = await listTypesOnSale();
        if (types.kind === "success") {
          const current = types.data.find((type) => type.code === request.ticketType);
          if (!current) return { kind: "not-on-sale" };
          return { kind: "price-changed", priceCents: current.priceCents, nextRequestId: crypto.randomUUID() };
        }
      }
      return { kind: "refused", nextRequestId: crypto.randomUUID() };
    }
  }
}
