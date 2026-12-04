import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EXPIRED_SESSION_PATH, SESSION_COOKIE, readSession } from "../../../lib/session";
import { formatPrice, listOwnTickets } from "../../../lib/tickets-api";
import PageIntro from "../../ui/PageIntro";
import OwnedTickets from "./OwnedTickets";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My tickets — MetroIsJustABus",
};

const STATUS = { ACTIVE: "Active", USED: "Used", EXPIRED: "Expired" } as const;

/** Dates and times are shown in Portugal's local time (conventions.md). */
const TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Lisbon",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/**
 * All tickets of the signed-in passenger, newest first (006 US2; FR-009 to FR-011). Guarded by `proxy.ts`. Each
 * ticket is drawn like the ones on sale; its stub carries the status (active, used or expired) and the price paid.
 */
export default async function MyTicketsPage() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !readSession(token)) redirect(EXPIRED_SESSION_PATH);
  const tickets = await listOwnTickets(token);
  if (tickets.kind === "unauthenticated") redirect(EXPIRED_SESSION_PATH);

  return (
    <>
      <PageIntro title="My tickets">Every ticket you bought, newest first.</PageIntro>
      {tickets.kind !== "success" ? (
        <p role="alert" className="notice notice--error">
          Your tickets are temporarily unavailable. Please try again in a moment.
        </p>
      ) : tickets.data.length === 0 ? (
        <div className="owned-empty glass glass--card enter" style={{ "--i": 2 } as CSSProperties}>
          <span className="owned-empty__dashes" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <p role="status" className="owned-empty__title">
            You have no tickets yet.
          </p>
          <p className="owned-empty__hint">Tickets you buy appear here, newest first, with their status.</p>
          <Link href="/tickets" className="btn btn--primary">
            Buy a ticket
          </Link>
        </div>
      ) : (
        <OwnedTickets>
          {tickets.data.map((ticket) => (
            <li key={ticket.id}>
              <article
                className="owned"
                data-kind={ticket.ticketType}
                data-status={ticket.status}
                aria-labelledby={`ticket-${ticket.id}`}
              >
                <div className="owned__main">
                  <h2 id={`ticket-${ticket.id}`} className="owned__name">
                    <span className="shop-option__dash" aria-hidden="true" />
                    {ticket.name}
                  </h2>
                  <p className="owned__conditions">{ticket.conditions}</p>
                  <dl className="owned__dates">
                    <div>
                      <dt>Bought</dt>
                      <dd>{TIME.format(new Date(ticket.purchasedAt))}</dd>
                    </div>
                    {ticket.expiresAt && (
                      <div>
                        <dt>Expires</dt>
                        <dd>{TIME.format(new Date(ticket.expiresAt))}</dd>
                      </div>
                    )}
                  </dl>
                </div>
                <div className="owned__side">
                  <span className="owned__status">{STATUS[ticket.status]}</span>
                  {ticket.status === "ACTIVE" && (
                    <Link href={`/account/validate?ticket=${ticket.id}`} className="owned__validate">
                      Validate
                    </Link>
                  )}
                  <dl className="owned__paid">
                    <dt>Price paid</dt>
                    <dd>{formatPrice(ticket.pricePaidCents)}</dd>
                  </dl>
                </div>
              </article>
            </li>
          ))}
        </OwnedTickets>
      )}
    </>
  );
}
