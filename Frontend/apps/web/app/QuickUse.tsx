"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Departure } from "../lib/departures";
import { loadViewer } from "./account/validate/actions";
import type { Viewer } from "./account/validate/attempt";
import { OutcomeNotice, TIME } from "./account/validate/Outcome";
import { useValidation } from "./account/validate/useValidation";

type Passenger = Extract<Viewer, { kind: "passenger" }>;

/**
 * "Quick use" in the map's stop card (007 US1): validates one of the passenger's active tickets on the next departure
 * from this stop, the first one listed that is neither cancelled nor skipping the stop. The same attempt as the
 * validator page; `ticketing` decides. Visitors are asked to sign in; staff see nothing.
 */
export function QuickUse({ stopId, next }: { stopId: string; next: Departure | null }) {
  const [viewer, setViewer] = useState<Viewer | null>(null);

  useEffect(() => {
    let alive = true;
    loadViewer()
      .then((answer) => alive && setViewer(answer))
      .catch(() => alive && setViewer({ kind: "staff" }));
    return () => {
      alive = false;
    };
  }, []);

  if (viewer?.kind === "visitor") {
    return (
      <p className="quick-use__hint">
        <Link href="/login">Sign in</Link> to quick use a ticket on the next departure.
      </p>
    );
  }
  return viewer?.kind === "passenger" ? <QuickUseForm passenger={viewer} stopId={stopId} next={next} /> : null;
}

function QuickUseForm({ passenger, stopId, next }: { passenger: Passenger; stopId: string; next: Departure | null }) {
  const sender = useValidation(passenger.accountId, passenger.firstRequestId);
  const tickets = passenger.tickets.filter((ticket) => !sender.spent.has(ticket.id));
  const [chosen, setChosen] = useState("");
  const ticketId = tickets.some((ticket) => ticket.id === chosen) ? chosen : (tickets[0]?.id ?? "");

  return (
    <div className="quick-use">
      {sender.pending ? (
        <div className="notice notice--info" role="alert">
          <p>The answer to your last validation was lost. Send it again to see its result.</p>
          <button type="button" className="btn btn--outline" disabled={sender.busy} onClick={() => sender.pending && void sender.send(sender.pending)}>
            Send it again
          </button>
        </div>
      ) : tickets.length === 0 ? (
        <p className="quick-use__hint">
          No active tickets. <Link href="/tickets">Buy a ticket</Link>
        </p>
      ) : next ? (
        <form
          className="quick-use__form"
          aria-label="Quick use a ticket"
          onSubmit={(event) => {
            event.preventDefault();
            if (!ticketId || sender.busy) return;
            void sender.send({
              validationRequestId: sender.requestId,
              ticketId,
              lineId: next.lineId,
              directionId: next.directionId,
              tripId: next.tripId,
              stopId,
            });
          }}
        >
          {tickets.length > 1 && (
            <select
              className="input input--plain"
              aria-label="Ticket"
              value={ticketId}
              onChange={(event) => setChosen(event.target.value)}
            >
              {tickets.map((ticket) => (
                <option key={ticket.id} value={ticket.id}>
                  {ticket.name}
                  {ticket.expiresAt ? ` — valid until ${TIME.format(new Date(ticket.expiresAt))}` : ""}
                </option>
              ))}
            </select>
          )}
          <button
            type="submit"
            className="btn btn--primary quick-use__go"
            aria-label={`Quick use on the ${next.time} to ${next.destination}`}
            disabled={sender.busy}
          >
            {sender.busy ? "Validating…" : `Quick use · ${next.time}`}
          </button>
          <span className="quick-use__hint">
            To {next.destination}
            {tickets.length === 1 ? ` · ${tickets[0].name.toLowerCase()}` : ""}
          </span>
        </form>
      ) : null}
      {sender.last && <OutcomeNotice outcome={sender.last.outcome} />}
    </div>
  );
}
