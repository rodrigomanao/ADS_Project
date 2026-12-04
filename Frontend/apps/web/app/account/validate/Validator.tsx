"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { loadTrips } from "./actions";
import type { OfferedTrip } from "./attempt";
import { OutcomeNotice, TIME } from "./Outcome";
import { useValidation } from "./useValidation";

export type ValidatorLine = {
  lineId: string;
  designation: string;
  directions: { directionId: string; label: string }[];
};

export type ValidatorTicket = { id: string; name: string; expiresAt: string | null };

type Props = {
  accountId: string;
  tickets: ValidatorTicket[];
  lines: ValidatorLine[];
  /** A fresh attempt identifier, created on the server (006 P-09). */
  firstRequestId: string;
  /** A ticket chosen on "My tickets". */
  chosenTicket?: string;
};

/**
 * The validator form (007 US1; FR-003, FR-005). The passenger picks a ticket, a line and direction, one of today's
 * trips and a stop of it; `useValidation` sends the attempt and keeps it until its decision is known.
 */
export default function Validator({ accountId, tickets, lines, firstRequestId, chosenTicket }: Props) {
  const [ticketId, setTicketId] = useState(
    tickets.some((ticket) => ticket.id === chosenTicket) ? (chosenTicket as string) : (tickets[0]?.id ?? ""),
  );
  const [lineId, setLineId] = useState(lines[0]?.lineId ?? "");
  const [directionId, setDirectionId] = useState(lines[0]?.directions[0]?.directionId ?? "");
  // Trips of the chosen line and direction; while they load for a new choice, the key does not match.
  const [loaded, setLoaded] = useState<{ key: string; trips: OfferedTrip[] | "unavailable" } | null>(null);
  const [tripId, setTripId] = useState("");
  const [stopId, setStopId] = useState("");
  const { requestId, busy, last, pending, send } = useValidation(accountId, firstRequestId);
  const outcome = last?.outcome ?? null;
  const tripsKey = `${lineId}|${directionId}`;
  const trips = loaded?.key === tripsKey ? loaded.trips : "loading";
  const line = lines.find((item) => item.lineId === lineId);
  const trip = Array.isArray(trips) ? trips.find((item) => item.tripId === tripId) : undefined;

  useEffect(() => {
    if (!lineId || !directionId) return;
    let current = true;
    const key = `${lineId}|${directionId}`;
    loadTrips(lineId, directionId)
      .then((result) => {
        if (!current) return;
        const offered = result.kind === "trips" ? result.trips : "unavailable";
        setLoaded({ key, trips: offered });
        const first = Array.isArray(offered) ? offered[0] : undefined;
        setTripId(first?.tripId ?? "");
        setStopId(first?.stops[0]?.stopId ?? "");
      })
      .catch(() => current && setLoaded({ key, trips: "unavailable" }));
    return () => {
      current = false;
    };
  }, [lineId, directionId]);

  function chooseLine(id: string) {
    setLineId(id);
    setDirectionId(lines.find((item) => item.lineId === id)?.directions[0]?.directionId ?? "");
  }

  function chooseTrip(id: string) {
    setTripId(id);
    const chosen = Array.isArray(trips) ? trips.find((item) => item.tripId === id) : undefined;
    setStopId(chosen?.stops[0]?.stopId ?? "");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!ticketId || !tripId || !stopId) return;
    void send({ validationRequestId: requestId, ticketId, lineId, directionId, tripId, stopId });
  }

  if (tickets.length === 0) {
    return (
      <div className="glass glass--card validator">
        <p role="status">You have no active tickets to validate.</p>
        <Link href="/tickets" className="btn btn--primary">
          Buy a ticket
        </Link>
      </div>
    );
  }

  return (
    <div className="validator">
      {pending && (
        <div className="notice notice--info" role="alert">
          <p>The answer to your last validation was lost. Send the same validation again to see its result.</p>
          <button type="button" className="btn btn--outline" disabled={busy} onClick={() => void send(pending)}>
            Send it again
          </button>
        </div>
      )}
      <form className="form glass glass--card" onSubmit={submit} aria-label="Validate a ticket">
        <div className="field">
          <label htmlFor="validate-ticket">Ticket</label>
          <select
            id="validate-ticket"
            className="input input--plain"
            value={ticketId}
            onChange={(event) => setTicketId(event.target.value)}
          >
            {tickets.map((ticket) => (
              <option key={ticket.id} value={ticket.id}>
                {ticket.name}
                {ticket.expiresAt ? ` — valid until ${TIME.format(new Date(ticket.expiresAt))}` : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="validator__row">
          <div className="field">
            <label htmlFor="validate-line">Line</label>
            <select
              id="validate-line"
              className="input input--plain"
              value={lineId}
              onChange={(event) => chooseLine(event.target.value)}
            >
              {lines.map((item) => (
                <option key={item.lineId} value={item.lineId}>
                  {item.designation}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="validate-direction">Direction</label>
            <select
              id="validate-direction"
              className="input input--plain"
              value={directionId}
              onChange={(event) => setDirectionId(event.target.value)}
            >
              {line?.directions.map((direction) => (
                <option key={direction.directionId} value={direction.directionId}>
                  {direction.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        {trips === "loading" ? (
          <p role="status" className="field__hint">
            Loading today&apos;s trips…
          </p>
        ) : trips === "unavailable" ? (
          <p role="alert" className="notice notice--error">
            Today&apos;s trips are temporarily unavailable. Please try again in a moment.
          </p>
        ) : trips.length === 0 ? (
          <p role="status" className="field__hint">
            No more trips run today on this line and direction.
          </p>
        ) : (
          <div className="validator__row">
            <div className="field">
              <label htmlFor="validate-trip">Trip (departure)</label>
              <select
                id="validate-trip"
                className="input input--plain"
                value={tripId}
                onChange={(event) => chooseTrip(event.target.value)}
              >
                {trips.map((item) => (
                  <option key={item.tripId} value={item.tripId}>
                    {item.departure}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="validate-stop">Stop</label>
              <select
                id="validate-stop"
                className="input input--plain"
                value={stopId}
                onChange={(event) => setStopId(event.target.value)}
              >
                {trip?.stops.map((stop) => (
                  <option key={stop.stopId} value={stop.stopId}>
                    {stop.name} ({stop.time})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
        <button type="submit" className="btn btn--primary" disabled={busy || !tripId || !stopId || Boolean(pending)}>
          {busy ? "Validating…" : "Validate"}
        </button>
      </form>
      {outcome && !(outcome.kind === "unknown" && pending) && <OutcomeNotice outcome={outcome} />}
    </div>
  );
}
