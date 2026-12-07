"use client";

import gsap from "gsap";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Departure } from "../lib/departures";
import { loadViewer } from "./account/validate/actions";
import type { Viewer } from "./account/validate/attempt";
import { OutcomeNotice } from "./account/validate/Outcome";
import { useValidation } from "./account/validate/useValidation";
import { TicketIcon } from "./ui/icons";
import { TicketPicker } from "./ui/TicketPicker";
import { useReveal } from "./ui/useReveal";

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
  // Motion (GSAP, 2026-12-07): the panel rises in, the answer rises in, and the button gives a short pulse when the
  // ticket is accepted. None of it with reduced motion.
  const panel = useRef<HTMLElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const go = useRef<HTMLButtonElement>(null);
  useReveal(panel, next?.tripId ?? null);
  useReveal(answer, sender.last);
  // The stop card is short: bring the answer into view inside it.
  useLayoutEffect(() => {
    if (!sender.last || !answer.current) return;
    const reduce = typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    answer.current.scrollIntoView?.({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
  }, [sender.last]);
  useLayoutEffect(() => {
    if (sender.last?.outcome.kind !== "decided" || sender.last.outcome.decision.result !== "ACCEPTED" || !go.current) return;
    if (typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const tween = gsap.fromTo(go.current, { scale: 1 }, { keyframes: { scale: [1, 1.04, 1] }, duration: 0.4, ease: "power2.out", clearProps: "transform" });
    return () => {
      tween.kill();
    };
  }, [sender.last]);

  return (
    <section ref={panel} className="quick-use" aria-label="Quick use">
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
          <header className="quick-use__head">
            <span className="quick-use__title">
              <TicketIcon />
              Quick use
            </span>
            <span className="quick-use__trip">
              {next.time} · To {next.destination}
            </span>
          </header>
          <TicketPicker label="Ticket" tickets={tickets} value={ticketId} onChange={setChosen} disabled={sender.busy} compact />
          <button
            ref={go}
            type="submit"
            className="btn btn--primary quick-use__go"
            aria-label={`Quick use on the ${next.time} to ${next.destination}`}
            disabled={sender.busy}
            aria-busy={sender.busy || undefined}
          >
            {sender.busy ? "Validating…" : `Use it on the ${next.time}`}
          </button>
        </form>
      ) : null}
      {sender.last && (
        <div ref={answer}>
          <OutcomeNotice outcome={sender.last.outcome} />
        </div>
      )}
    </section>
  );
}
