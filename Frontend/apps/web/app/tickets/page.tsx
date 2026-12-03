import type { Metadata } from "next";
import { getSession } from "../../lib/session";
import { listTypesOnSale } from "../../lib/tickets-api";
import PageIntro from "../ui/PageIntro";
import TicketShop, { type Shopper } from "./TicketShop";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tickets — MetroIsJustABus",
};

/**
 * Ticket types on sale, public, and purchase for passengers (006 US1; FR-002, FR-003, FR-006; P-09). The key of
 * the next purchase of each type is created here, on the server.
 */
export default async function TicketsPage() {
  const [session, types] = await Promise.all([getSession(), listTypesOnSale()]);
  const shopper: Shopper = !session
    ? { kind: "visitor" }
    : session.profile === "PASSENGER"
      ? { kind: "passenger", accountId: session.accountId }
      : { kind: "staff" };

  return (
    <>
      <PageIntro title="Tickets">Choose a ticket and how many. Passengers buy with their account.</PageIntro>
      {types.kind !== "success" ? (
        <p role="alert" className="notice notice--error">
          Tickets are temporarily unavailable. Please try again in a moment.
        </p>
      ) : types.data.length === 0 ? (
        <p role="status" className="notice notice--info">
          No tickets are on sale at the moment.
        </p>
      ) : (
        <TicketShop
          types={types.data}
          shopper={shopper}
          requestIds={Object.fromEntries(types.data.map((type) => [type.code, crypto.randomUUID()]))}
        />
      )}
    </>
  );
}
