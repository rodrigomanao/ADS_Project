"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { formatPrice, type PurchaseRequest, type TicketTypeCode } from "../../lib/tickets-api";
import { purchase } from "./actions";
import { clearPending, parsePending, readPending, storePending, type PurchaseOutcome } from "./purchase";

type Props = { type: TicketTypeCode; priceCents: number; accountId: string; requestId: string };

const noUpdates = () => () => {};

/**
 * Buys one ticket of a type (006 US1). The request is stored before it is sent and removed when its result is
 * known; while it is stored, only that same request can be sent again (FR-005, P-09).
 */
export default function BuyTicket({ type, priceCents, accountId, requestId }: Props) {
  const [price, setPrice] = useState(priceCents);
  const [nextId, setNextId] = useState(requestId);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<PurchaseOutcome | null>(null);
  const stored = useSyncExternalStore(noUpdates, () => readPending(type), () => null);
  const pending = parsePending(stored, accountId);

  useEffect(() => {
    if (stored && !parsePending(stored, accountId)) clearPending(type);
  }, [stored, accountId, type]);

  async function send(request: PurchaseRequest) {
    storePending({ accountId, request });
    setBusy(true);
    setOutcome(null);
    const result = await purchase(request).catch((): PurchaseOutcome => ({ kind: "unknown" }));
    if (result.kind !== "unknown" && result.kind !== "signed-out") clearPending(type);
    if ("nextRequestId" in result) setNextId(result.nextRequestId);
    if (result.kind === "price-changed") setPrice(result.priceCents);
    setOutcome(result);
    setBusy(false);
  }

  if (outcome?.kind === "signed-out") {
    return (
      <p role="alert" className="notice notice--error">
        <span>
          Your session has ended. {/* Not a Link: the address is a route that clears the cookie. */}
          <a href="/api/session/expired">Sign in again</a> to buy.
        </span>
      </p>
    );
  }
  if (outcome?.kind === "not-on-sale") {
    return (
      <p role="alert" className="notice notice--error">
        This ticket is no longer on sale.
      </p>
    );
  }

  return (
    <>
      {outcome?.kind === "confirmed" && (
        <p role="status" className="notice notice--success">
          <span>
            Purchase confirmed. See it in <Link href="/account/tickets">my tickets</Link>.
          </span>
        </p>
      )}
      {outcome?.kind === "price-changed" && (
        <p role="alert" className="notice notice--error">
          The price has changed to {formatPrice(price)}. Nothing was bought.
        </p>
      )}
      {outcome?.kind === "refused" && (
        <p role="alert" className="notice notice--error">
          This purchase was refused. Nothing was bought. Reload the page and try again.
        </p>
      )}
      {pending && !busy ? (
        <>
          <p role="alert" className="notice notice--error">
            <span>
              We do not know whether your last purchase, for {formatPrice(pending.priceCents)}, was completed. Finishing
              it here never buys a second ticket. You can also check <Link href="/account/tickets">my tickets</Link>.
            </span>
          </p>
          <button type="button" className="btn btn--primary btn--block" onClick={() => send(pending)}>
            Finish this purchase
          </button>
        </>
      ) : (
        <button
          type="button"
          className="btn btn--primary btn--block"
          disabled={busy}
          aria-busy={busy}
          onClick={() => send({ purchaseRequestId: nextId, ticketType: type, priceCents: price })}
        >
          {busy && <span className="btn__spinner" aria-hidden="true" />}
          Buy for {formatPrice(price)}
        </button>
      )}
    </>
  );
}
