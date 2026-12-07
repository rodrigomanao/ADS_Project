"use client";

import gsap from "gsap";
import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { Departure } from "../lib/departures";
import { loadViewer } from "./account/validate/actions";
import type { Viewer } from "./account/validate/attempt";
import { OutcomeNotice } from "./account/validate/Outcome";
import { useValidation } from "./account/validate/useValidation";
import { CloseIcon, TicketIcon } from "./ui/icons";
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
  // While it is not known who is signed in, the button's place is kept, so nothing moves when it appears.
  if (viewer === null) return next ? <div className="quick-use__placeholder" aria-hidden="true" /> : null;
  return viewer.kind === "passenger" ? <QuickUseForm passenger={viewer} stopId={stopId} next={next} /> : null;
}

function QuickUseForm({ passenger, stopId, next }: { passenger: Passenger; stopId: string; next: Departure | null }) {
  const sender = useValidation(passenger.accountId, passenger.firstRequestId);
  const tickets = passenger.tickets.filter((ticket) => !sender.spent.has(ticket.id));
  const [chosen, setChosen] = useState("");
  const ticketId = tickets.some((ticket) => ticket.id === chosen) ? chosen : (tickets[0]?.id ?? "");
  // The card shows the departures and one "Quick use" button; the button opens a panel over the departures with the
  // tickets, the button that uses one and its answer (2026-12-07, @rodrigomanao), so the card never scrolls. A lost
  // answer opens it by itself, as the passenger must send that attempt again.
  const [open, setOpen] = useState(false);
  const shown = open || Boolean(sender.pending);
  const panelId = useId();
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const go = useRef<HTMLButtonElement>(null);
  const reduce = () => typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // The panel is anchored to the bottom of the card and covers at least the departures; when its content needs more
  // room (a closed-stop notice above, a long answer), it grows upwards over the stop's name instead of being cut.
  useLayoutEffect(() => {
    const sheet = panel.current;
    const departures = sheet?.parentElement;
    const content = departures?.parentElement;
    if (!sheet || !departures || !content) return;
    sheet.style.minHeight = `${content.clientHeight - departures.offsetTop}px`;
  });

  // Opening: the panel rises over the departures and its parts follow (GSAP); the focus goes to the chosen ticket.
  useLayoutEffect(() => {
    if (!open || !panel.current) return;
    panel.current.querySelector<HTMLInputElement>("input[type=radio]:checked, button")?.focus({ preventScroll: true });
    if (reduce()) return;
    const timeline = gsap.timeline({ defaults: { ease: "power3.out", clearProps: "opacity,transform" } });
    timeline.fromTo(panel.current, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.38 });
    timeline.fromTo(panel.current.querySelectorAll(".quick-use__head, .ticket-pick, .quick-use__go"), { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.3, stagger: 0.05 }, 0.08);
    return () => {
      timeline.kill();
    };
  }, [open]);
  const close = () => {
    const done = () => {
      setOpen(false);
      opener.current?.focus({ preventScroll: true });
    };
    if (!panel.current || reduce()) return done();
    gsap.to(panel.current, { opacity: 0, y: 16, duration: 0.2, ease: "power2.in", onComplete: done });
  };

  useReveal(answer, sender.last);
  useLayoutEffect(() => {
    if (sender.last?.outcome.kind !== "decided" || sender.last.outcome.decision.result !== "ACCEPTED" || !go.current || reduce()) return;
    const tween = gsap.fromTo(go.current, { scale: 1 }, { keyframes: { scale: [1, 1.04, 1] }, duration: 0.4, ease: "power2.out", clearProps: "transform" });
    return () => {
      tween.kill();
    };
  }, [sender.last]);

  if (tickets.length === 0 && !sender.pending) {
    return (
      <p className="quick-use__hint">
        No active tickets. <Link href="/tickets">Buy a ticket</Link>
      </p>
    );
  }
  if (!next && !sender.pending) return null;

  return (
    <>
      {next && (
        <button
          ref={opener}
          type="button"
          className="btn btn--primary quick-use__open"
          aria-expanded={shown}
          aria-controls={panelId}
          aria-label={`Quick use a ticket on the ${next.time} to ${next.destination}`}
          onClick={() => setOpen(true)}
        >
          <TicketIcon />
          Quick use · {next.time}
        </button>
      )}
      {shown && (
        <section
          ref={panel}
          id={panelId}
          className="quick-use quick-use--sheet"
          aria-label="Quick use"
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
          }}
        >
          <header className="quick-use__head">
            <span className="quick-use__title">
              <TicketIcon />
              Quick use
            </span>
            <button type="button" className="quick-use__close" aria-label="Close quick use" onClick={close}>
              <CloseIcon />
            </button>
          </header>
          {next && (
            <p className="quick-use__trip">
              {next.time} · To {next.destination}
            </p>
          )}
          {sender.pending ? (
            <div className="notice notice--info" role="alert">
              <p>The answer to your last validation was lost. Send it again to see its result.</p>
              <button type="button" className="btn btn--outline" disabled={sender.busy} onClick={() => sender.pending && void sender.send(sender.pending)}>
                Send it again
              </button>
            </div>
          ) : (
            next && (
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
                {tickets.length > 0 ? (
                  <TicketPicker label="Ticket" tickets={tickets} value={ticketId} onChange={setChosen} disabled={sender.busy} />
                ) : (
                  <p className="quick-use__hint">
                    No active tickets left. <Link href="/tickets">Buy a ticket</Link>
                  </p>
                )}
                {tickets.length > 0 && (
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
                )}
              </form>
            )
          )}
          {sender.last && (
            <div ref={answer}>
              <OutcomeNotice outcome={sender.last.outcome} />
            </div>
          )}
        </section>
      )}
    </>
  );
}
