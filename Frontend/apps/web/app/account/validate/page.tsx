import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EXPIRED_SESSION_PATH, SESSION_COOKIE, readSession } from "../../../lib/session";
import { listOwnTickets } from "../../../lib/tickets-api";
import { cachedLines } from "../../../lib/timetable-cache";
import PageIntro from "../../ui/PageIntro";
import Validator, { type ValidatorLine } from "./Validator";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Validate a ticket — MetroIsJustABus",
};

type Props = { searchParams: Promise<{ ticket?: string }> };

/**
 * The validator (007 US1; Q-02, C-01): it stands in for the device on board. The signed-in passenger chooses one of
 * their active tickets, the line, direction, trip and stop, and sees the decision at once. Guarded by `proxy.ts`
 * (passengers only) and by `ticketing`.
 */
export default async function ValidatePage({ searchParams }: Props) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = token ? readSession(token) : null;
  if (!token || !session) redirect(EXPIRED_SESSION_PATH);
  const [params, tickets, lines] = await Promise.all([searchParams, listOwnTickets(token), cachedLines()]);
  if (tickets.kind === "unauthenticated") redirect(EXPIRED_SESSION_PATH);

  const active = tickets.kind === "success" ? tickets.data.filter((ticket) => ticket.status === "ACTIVE") : [];
  const offeredLines: ValidatorLine[] =
    lines.kind === "success"
      ? lines.data
          .filter((line) => line.directions.length > 0)
          .map((line) => ({
            lineId: line.lineId,
            designation: line.designation,
            directions: line.directions.map((direction) => ({
              directionId: direction.directionId,
              label: `To ${direction.destinationLabel}`,
            })),
          }))
      : [];

  return (
    <>
      <PageIntro title="Validate a ticket">Choose your ticket and the trip you are boarding.</PageIntro>
      <p className="occupancy-back">
        <Link href="/account/tickets">My tickets</Link>
      </p>
      {tickets.kind !== "success" || lines.kind !== "success" ? (
        <p role="alert" className="notice notice--error">
          Validation is temporarily unavailable. Please try again in a moment.
        </p>
      ) : (
        <Validator
          accountId={session.accountId}
          tickets={active.map((ticket) => ({ id: ticket.id, name: ticket.name, expiresAt: ticket.expiresAt }))}
          lines={offeredLines}
          firstRequestId={crypto.randomUUID()}
          chosenTicket={params.ticket}
        />
      )}
    </>
  );
}
