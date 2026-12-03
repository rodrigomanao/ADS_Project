import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EXPIRED_SESSION_PATH, SESSION_COOKIE, readSession } from "../../../lib/session";
import { listAllTypes } from "../../../lib/tickets-api";
import PageIntro from "../../ui/PageIntro";
import TicketTypeForm from "./TicketTypeForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ticket types — MetroIsJustABus",
};

/** Staff maintenance of the ticket types (006 US3; FR-012 to FR-015). Guarded by `proxy.ts` and by `ticketing`. */
export default async function StaffTicketTypesPage() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !readSession(token)) redirect(EXPIRED_SESSION_PATH);
  const types = await listAllTypes(token);
  if (types.kind === "unauthenticated") redirect(EXPIRED_SESSION_PATH);

  return (
    <>
      <PageIntro title="Ticket types">Changes apply to later purchases only.</PageIntro>
      <p className="occupancy-back">
        <Link href="/staff">Staff area</Link>
      </p>
      {types.kind !== "success" ? (
        <p role="alert" className="notice notice--error">
          Ticket types are temporarily unavailable. Please try again in a moment.
        </p>
      ) : (
        <ul className="type-forms" aria-label="Ticket types">
          {types.data.map((type, index) => (
            <li key={type.code} className="glass glass--card" style={{ "--i": index } as CSSProperties}>
              <TicketTypeForm type={type} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
