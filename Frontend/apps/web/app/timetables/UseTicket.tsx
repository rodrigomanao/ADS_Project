"use client";

import Link from "next/link";
import { useState } from "react";
import type { Leg } from "../../lib/journeys";
import { OutcomeNotice, TIME } from "../account/validate/Outcome";
import type { ValidationSender } from "../account/validate/useValidation";
import type { ValidatorTicket } from "../account/validate/Validator";

/** The signed-in passenger's side of the planner: active tickets and the sender of validations. */
export type Rider = { tickets: ValidatorTicket[]; sender: ValidationSender };

/**
 * "Use a ticket" on a leg of an open trip card (007 US1): validates one of the passenger's active tickets on that
 * trip at the stop where the leg boards, the same attempt as the validator page (`/account/validate`).
 */
export function UseTicket({ leg, rider }: { leg: Leg; rider: Rider }) {
  const { sender } = rider;
  const tickets = rider.tickets.filter((ticket) => !sender.spent.has(ticket.id));
  const [chosen, setChosen] = useState("");
  const ticketId = tickets.some((ticket) => ticket.id === chosen) ? chosen : (tickets[0]?.id ?? "");
  const boarding = leg.stops[0];
  const here = sender.last?.request.tripId === leg.tripId ? sender.last.outcome : null;
  const id = `use-ticket-${leg.tripId}`;

  return (
    <div className="use-ticket">
      {tickets.length === 0 ? (
        <p className="use-ticket__none">
          No active tickets. <Link href="/tickets">Buy a ticket</Link>
        </p>
      ) : (
        <form
          className="use-ticket__form"
          aria-label={`Use a ticket on the ${leg.designation} trip from ${boarding.name}`}
          onSubmit={(event) => {
            event.preventDefault();
            if (!ticketId || sender.busy || sender.pending) return;
            void sender.send({
              validationRequestId: sender.requestId,
              ticketId,
              lineId: leg.lineId,
              directionId: leg.directionId,
              tripId: leg.tripId,
              stopId: boarding.stopId,
            });
          }}
        >
          <label htmlFor={id}>Use a ticket at {boarding.name}</label>
          <select id={id} className="input input--plain" value={ticketId} onChange={(event) => setChosen(event.target.value)}>
            {tickets.map((ticket) => (
              <option key={ticket.id} value={ticket.id}>
                {ticket.name}
                {ticket.expiresAt ? ` — valid until ${TIME.format(new Date(ticket.expiresAt))}` : ""}
              </option>
            ))}
          </select>
          <button type="submit" className="btn btn--primary" disabled={sender.busy || Boolean(sender.pending)}>
            {sender.busy ? "Validating…" : "Validate"}
          </button>
        </form>
      )}
      {here && <OutcomeNotice outcome={here} />}
    </div>
  );
}
