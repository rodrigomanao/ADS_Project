import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "../../lib/session";
import { formatPrice, listTypesOnSale } from "../../lib/tickets-api";
import PageIntro from "../ui/PageIntro";
import BuyTicket from "./BuyTicket";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tickets — MetroIsJustABus",
};

const VALIDITY = {
  THIRTY_DAYS_FROM_PURCHASE: "30 days from purchase",
  TWENTY_FOUR_HOURS_FROM_FIRST_VALIDATION: "24 hours from the first validation",
} as const;
const TRIPS = { ONE: "One journey", UNLIMITED: "Unlimited journeys" } as const;

/**
 * Ticket types on sale, public, and purchase for passengers (006 US1; FR-002, FR-003, FR-006; P-09). The key of
 * each purchase is created here, on the server.
 */
export default async function TicketsPage() {
  const [session, types] = await Promise.all([getSession(), listTypesOnSale()]);

  return (
    <>
      <PageIntro title="Tickets">Choose a ticket. Passengers buy with their account.</PageIntro>
      {types.kind !== "success" ? (
        <p role="alert" className="notice notice--error">
          Tickets are temporarily unavailable. Please try again in a moment.
        </p>
      ) : types.data.length === 0 ? (
        <p role="status" className="notice notice--info">
          No tickets are on sale at the moment.
        </p>
      ) : (
        <div className="tiles">
          {types.data.map((type) => (
            <article key={type.code} className="glass glass--card tile" aria-labelledby={`type-${type.code}`}>
              <h2 id={`type-${type.code}`}>{type.name}</h2>
              <p className="ticket-price">{formatPrice(type.priceCents)}</p>
              <dl className="ticket-facts">
                <div>
                  <dt>Validity</dt>
                  <dd>{VALIDITY[type.validity]}</dd>
                </div>
                <div>
                  <dt>Journeys</dt>
                  <dd>{TRIPS[type.permittedTrips]}</dd>
                </div>
              </dl>
              <p>{type.conditions}</p>
              <div className="ticket-buy">
                {!session ? (
                  <Link href="/login" className="btn btn--outline btn--block">
                    Sign in to buy
                  </Link>
                ) : session.profile === "PASSENGER" ? (
                  <BuyTicket
                    type={type.code}
                    priceCents={type.priceCents}
                    accountId={session.accountId}
                    requestId={crypto.randomUUID()}
                  />
                ) : (
                  <p>Only passengers can buy tickets.</p>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
