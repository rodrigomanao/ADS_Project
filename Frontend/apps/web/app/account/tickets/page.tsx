import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EXPIRED_SESSION_PATH, SESSION_COOKIE, readSession } from "../../../lib/session";
import { formatPrice, listOwnTickets } from "../../../lib/tickets-api";
import PageIntro from "../../ui/PageIntro";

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

/** All tickets of the signed-in passenger, newest first (006 US2; FR-009 to FR-011). Guarded by `proxy.ts`. */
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
        <>
          <p role="status" className="notice notice--info">
            You have no tickets yet.
          </p>
          <Link href="/tickets" className="btn btn--primary">
            Buy a ticket
          </Link>
        </>
      ) : (
        <div className="tiles">
          {tickets.data.map((ticket) => (
            <article key={ticket.id} className="glass glass--card tile" aria-labelledby={`ticket-${ticket.id}`}>
              <h2 id={`ticket-${ticket.id}`}>{ticket.name}</h2>
              <span className="badge">{STATUS[ticket.status]}</span>
              <dl className="ticket-facts">
                <div>
                  <dt>Price paid</dt>
                  <dd>{formatPrice(ticket.pricePaidCents)}</dd>
                </div>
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
              <p>{ticket.conditions}</p>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
