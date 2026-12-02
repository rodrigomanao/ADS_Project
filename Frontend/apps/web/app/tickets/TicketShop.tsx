"use client";

import gsap from "gsap";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import {
  formatPrice,
  TRIPS_TEXT,
  VALIDITY_TEXT,
  type PurchaseRequest,
  type TicketTypeCode,
  type TicketTypeOnSale,
} from "../../lib/tickets-api";
import { ArrowRightIcon, MinusIcon, PlusIcon } from "../ui/icons";
import { purchase } from "./actions";
import { clearPending, parsePending, readPending, storePending, type PurchaseOutcome } from "./purchase";

/** Who is looking: visitors are asked to sign in, staff are told only passengers buy (FR-003). */
export type Shopper = { kind: "visitor" } | { kind: "staff" } | { kind: "passenger"; accountId: string };

type Props = {
  types: TicketTypeOnSale[];
  shopper: Shopper;
  /** A fresh purchase key per type, created on the server (P-09). */
  requestIds: Record<string, string>;
};

/** Most tickets one confirmation may buy (decision of the student, 2026-12-02; spec A-05: one purchase each). */
export const MAX_QUANTITY = 5;

type Step = "choose" | "confirm" | "done";

const noUpdates = () => () => {};

/** Motion only when the browser can say the visitor has not asked for less (tests and reduced motion: none). */
function moves(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
}

/**
 * The ticket shop (006 US1): the types on sale as choices on the left and the purchase on the right, as the
 * journey planner lays out its trip card and its results. The purchase asks how many tickets (1 to 5), then asks
 * for confirmation with the total, and only "Pay" sends anything. Each ticket is its own purchase with its own key
 * (A-05), sent one after the other; the first that does not succeed stops the rest. Each request is stored before
 * it is sent and removed when its result is known; while it is stored, only that same request can be sent again
 * (FR-005, P-09).
 *
 * Motion (GSAP, as the rest of the site): choosing a ticket slowly blooms its type's tint from its coloured mark
 * (a feathered circle, about a second, power2.out) while the card left behind fades, and the purchase card's
 * ticket name crossfades; the purchase card follows the height of each step, a changed total
 * rolls in, and the tick of a confirmed purchase is drawn. None of it runs with reduced motion: the tint simply
 * changes.
 */
export default function TicketShop({ types, shopper, requestIds }: Props) {
  const [selected, setSelected] = useState<TicketTypeCode>(types[0].code);
  const [prices, setPrices] = useState<Record<string, number>>(() =>
    Object.fromEntries(types.map((type) => [type.code, type.priceCents])),
  );
  const [ids, setIds] = useState<Record<string, string>>(requestIds);
  const [offSale, setOffSale] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [step, setStep] = useState<Step>("choose");
  const [busy, setBusy] = useState(false);
  // Finishing a stored purchase keeps its own view while it is sent.
  const [finishing, setFinishing] = useState(false);
  const [outcome, setOutcome] = useState<PurchaseOutcome | null>(null);
  const [run, setRun] = useState<{ asked: number; bought: number } | null>(null);

  const type = types.find((item) => item.code === selected) ?? types[0];
  const price = prices[type.code];
  const total = price * quantity;
  const accountId = shopper.kind === "passenger" ? shopper.accountId : "";
  const stored = useSyncExternalStore(noUpdates, () => readPending(type.code), () => null);
  const pending = shopper.kind === "passenger" ? parsePending(stored, accountId) : null;

  const previous = useRef<TicketTypeCode | null>(null);
  const options = useRef<HTMLFieldSetElement>(null);
  const headName = useRef<HTMLSpanElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const lastHeight = useRef<number | null>(null);
  const totalText = useRef<HTMLSpanElement>(null);
  const firstTotal = useRef(true);
  const tick = useRef<SVGSVGElement>(null);
  const payButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (stored && shopper.kind === "passenger" && !parsePending(stored, accountId)) clearPending(type.code);
  }, [stored, accountId, type.code, shopper.kind]);

  // The chosen card blooms with its tint from its mark, slowly and softly (a feathered circle, transform and opacity
  // only); the card left behind fades out without shrinking; the purchase card's ticket name crossfades.
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = selected;
    if (!before || before === selected || !options.current || !moves()) return;
    const dot = (code: string) => options.current?.querySelector<HTMLElement>(`[data-kind="${code}"] .bloom__dot`) ?? null;
    const timeline = gsap.timeline({ defaults: { clearProps: "transform,opacity" } });
    const out = dot(before);
    const into = dot(selected);
    if (out) timeline.fromTo(out, { scale: 1, opacity: 1 }, { opacity: 0, duration: 0.6, ease: "sine.inOut" }, 0);
    if (into) timeline.fromTo(into, { scale: 0.04, opacity: 0.25 }, { scale: 1, opacity: 1, duration: 1.05, ease: "power2.out" }, 0);
    if (headName.current) {
      timeline.fromTo(
        headName.current,
        { opacity: 0, y: 6 },
        { opacity: 1, y: 0, duration: 0.55, ease: "power2.out", clearProps: "opacity,transform" },
        0.1,
      );
    }
    return () => {
      timeline.kill();
    };
  }, [selected]);

  // The purchase card grows or shrinks to each step; the new content settles in as it does.
  const view = `${step}-${busy && !finishing}-${Boolean(pending)}-${outcome?.kind ?? "none"}-${type.code}`;
  useLayoutEffect(() => {
    const element = body.current;
    if (!element) return;
    element.style.height = "";
    const to = element.offsetHeight;
    const from = lastHeight.current;
    lastHeight.current = to;
    if (from === null || from === to || !moves()) return;
    const timeline = gsap.timeline();
    timeline.fromTo(element, { height: from }, { height: to, duration: 0.45, ease: "power3.inOut", clearProps: "height" });
    timeline.fromTo(
      element.firstElementChild,
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.4, ease: "power3.out", clearProps: "opacity,transform" },
      0.1,
    );
    return () => {
      timeline.kill();
    };
  }, [view]);

  // A changed total rolls in from below.
  useLayoutEffect(() => {
    if (firstTotal.current) {
      firstTotal.current = false;
      return;
    }
    if (!totalText.current || !moves()) return;
    const tween = gsap.fromTo(
      totalText.current,
      { yPercent: 45, opacity: 0 },
      { yPercent: 0, opacity: 1, duration: 0.38, ease: "power3.out", clearProps: "transform,opacity" },
    );
    return () => {
      tween.kill();
    };
  }, [total]);

  // A confirmed purchase: the circle settles and the tick is drawn.
  useLayoutEffect(() => {
    if (step !== "done" || !tick.current || !moves()) return;
    const circle = tick.current.querySelector("circle");
    const mark = tick.current.querySelector("path");
    const timeline = gsap.timeline();
    if (circle) timeline.fromTo(circle, { scale: 0.6, opacity: 0, transformOrigin: "50% 50%" }, { scale: 1, opacity: 1, duration: 0.45, ease: "power3.out" });
    if (mark) {
      const length = mark.getTotalLength();
      timeline.fromTo(
        mark,
        { strokeDasharray: length, strokeDashoffset: length },
        { strokeDashoffset: 0, duration: 0.45, ease: "power2.out" },
        0.18,
      );
    }
    return () => {
      timeline.kill();
    };
  }, [step]);

  useEffect(() => {
    if (step === "confirm") payButton.current?.focus();
  }, [step]);

  function choose(code: TicketTypeCode) {
    if (code === selected) return;
    setSelected(code);
    setQuantity(1);
    setStep("choose");
    setOutcome(null);
    setRun(null);
  }

  /** Sends one purchase and records what it changes; the result says whether to go on. */
  async function attempt(request: PurchaseRequest): Promise<PurchaseOutcome> {
    storePending({ accountId, request });
    const result = await purchase(request).catch((): PurchaseOutcome => ({ kind: "unknown" }));
    if (result.kind !== "unknown" && result.kind !== "signed-out") clearPending(request.ticketType);
    if ("nextRequestId" in result) setIds((current) => ({ ...current, [request.ticketType]: result.nextRequestId }));
    if (result.kind === "price-changed") {
      setPrices((current) => ({ ...current, [request.ticketType]: result.priceCents }));
    }
    if (result.kind === "not-on-sale") setOffSale((current) => [...current, request.ticketType]);
    return result;
  }

  async function buy(count: number, first: PurchaseRequest) {
    setBusy(true);
    setOutcome(null);
    setRun(null);
    let request = first;
    let bought = 0;
    let last: PurchaseOutcome = { kind: "unknown" };
    for (let i = 0; i < count; i++) {
      last = await attempt(request);
      if (last.kind !== "confirmed") break;
      bought++;
      request = { purchaseRequestId: last.nextRequestId, ticketType: request.ticketType, priceCents: request.priceCents };
    }
    setRun({ asked: count, bought });
    setOutcome(last);
    setBusy(false);
    setStep(last.kind === "confirmed" ? "done" : "choose");
  }

  const isOffSale = offSale.includes(type.code);

  return (
    <div className="shop">
      <fieldset ref={options} className="shop-options enter" style={{ "--i": 2 } as CSSProperties}>
        <legend className="visually-hidden">Choose a ticket</legend>
        {types.map((item) => {
          const chosen = item.code === type.code;
          return (
            <label
              key={item.code}
              className={`shop-option${chosen ? " is-chosen" : ""}`}
              data-kind={item.code}
              data-off-sale={offSale.includes(item.code) || undefined}
            >
              <span className="bloom" aria-hidden="true">
                <span className="bloom__dot" />
              </span>
              <input
                type="radio"
                name="ticket-type"
                className="visually-hidden"
                value={item.code}
                checked={chosen}
                onChange={() => choose(item.code)}
              />
              <span className="shop-option__head">
                <span className="shop-option__dash" aria-hidden="true" />
                <span className="shop-option__name">{item.name}</span>
                <span className="shop-option__price">{formatPrice(prices[item.code])}</span>
              </span>
              <span className="shop-option__conditions">{item.conditions}</span>
              <span className="shop-option__facts">
                <span>
                  <span className="shop-option__fact-label">Validity</span>
                  <span className="shop-option__fact">{VALIDITY_TEXT[item.validity]}</span>
                </span>
                <span>
                  <span className="shop-option__fact-label">Journeys</span>
                  <span className="shop-option__fact">{TRIPS_TEXT[item.permittedTrips]}</span>
                </span>
              </span>
            </label>
          );
        })}
      </fieldset>

      <section
        className="checkout glass glass--card enter"
        style={{ "--i": 3 } as CSSProperties}
        aria-label="Your purchase"
        data-kind={type.code}
      >
        <header className="checkout__head">
          <span className="checkout__label">Your ticket</span>
          <span ref={headName} className="checkout__name">
            <span className="shop-option__dash" aria-hidden="true" />
            {type.name}
          </span>
        </header>
        <div className="checkout__body" ref={body}>
          <div className="checkout__view">
            {shopper.kind === "visitor" ? (
              <div className="checkout__section">
                <p className="checkout__note">Passengers buy with their account.</p>
                <Link href="/login" className="btn btn--outline btn--block">
                  Sign in to buy
                </Link>
              </div>
            ) : shopper.kind === "staff" ? (
              <div className="checkout__section">
                <p className="checkout__note">Only passengers can buy tickets.</p>
              </div>
            ) : outcome?.kind === "signed-out" ? (
              <div className="checkout__section">
                <p role="alert" className="notice notice--error">
                  <span>
                    Your session has ended. {/* Not a Link: the address is a route that clears the cookie. */}
                    <a href="/api/session/expired">Sign in again</a> to buy.
                  </span>
                </p>
              </div>
            ) : pending && (!busy || finishing) ? (
              <div className="checkout__section">
                {run && run.bought > 0 && (
                  <p role="status" className="notice notice--info">
                    {run.bought} of {run.asked} tickets were bought. The others were not sent.
                  </p>
                )}
                <p role="alert" className="notice notice--error">
                  <span>
                    We do not know whether your last purchase, for {formatPrice(pending.priceCents)}, was completed.
                    Finishing it here never buys a second ticket. You can also check{" "}
                    <Link href="/account/tickets">my tickets</Link>.
                  </span>
                </p>
                <button
                  type="button"
                  className="btn btn--primary btn--block"
                  disabled={busy}
                  aria-busy={busy}
                  onClick={async () => {
                    setFinishing(true);
                    await buy(1, pending);
                    setFinishing(false);
                  }}
                >
                  {busy && <span className="btn__spinner" aria-hidden="true" />}
                  Finish this purchase
                </button>
              </div>
            ) : step === "done" ? (
              <div className="checkout__section checkout__done">
                <svg ref={tick} className="checkout__tick" viewBox="0 0 48 48" aria-hidden="true">
                  <circle cx="24" cy="24" r="22" />
                  <path d="m15 24.5 6 6 12-13" />
                </svg>
                <p role="status" className="checkout__done-text">
                  {run && run.bought > 1 ? `${run.bought} tickets bought.` : "Purchase confirmed."}
                  <span className="checkout__done-hint">
                    See {run && run.bought > 1 ? "them" : "it"} in <Link href="/account/tickets">my tickets</Link>.
                  </span>
                </p>
                <button
                  type="button"
                  className="btn btn--outline btn--block"
                  onClick={() => {
                    setStep("choose");
                    setQuantity(1);
                    setOutcome(null);
                    setRun(null);
                  }}
                >
                  Buy more
                </button>
              </div>
            ) : step === "confirm" ? (
              <div
                className="checkout__section"
                role="group"
                aria-label="Confirm your purchase"
                onKeyDown={(event) => {
                  if (event.key === "Escape" && !busy) setStep("choose");
                }}
              >
                <p className="checkout__question">Confirm your purchase</p>
                <dl className="checkout__summary">
                  <div>
                    <dt>Tickets</dt>
                    <dd>
                      {quantity} × {type.name}
                    </dd>
                  </div>
                  <div>
                    <dt>Total</dt>
                    <dd className="checkout__total">{formatPrice(total)}</dd>
                  </div>
                </dl>
                <p className="checkout__fine">Each ticket is bought as a separate purchase.</p>
                <div className="checkout__actions">
                  <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => setStep("choose")}>
                    Back
                  </button>
                  <button
                    ref={payButton}
                    type="button"
                    className="btn btn--primary checkout__pay"
                    disabled={busy}
                    aria-busy={busy}
                    onClick={() =>
                      buy(quantity, { purchaseRequestId: ids[type.code], ticketType: type.code, priceCents: price })
                    }
                  >
                    {busy && <span className="btn__spinner" aria-hidden="true" />}
                    Pay {formatPrice(total)}
                  </button>
                </div>
              </div>
            ) : (
              <div className="checkout__section">
                {run && run.bought > 0 && outcome?.kind !== "confirmed" && (
                  <p role="status" className="notice notice--info">
                    {run.bought} of {run.asked} tickets were bought. The others were not sent.
                  </p>
                )}
                {outcome?.kind === "price-changed" && (
                  <p role="alert" className="notice notice--error">
                    The price has changed to {formatPrice(price)}. Nothing more was bought.
                  </p>
                )}
                {outcome?.kind === "refused" && (
                  <p role="alert" className="notice notice--error">
                    This purchase was refused. Nothing more was bought. Reload the page and try again.
                  </p>
                )}
                {isOffSale ? (
                  <p role="alert" className="notice notice--error">
                    This ticket is no longer on sale.
                  </p>
                ) : (
                  <>
                    <div className="checkout__row">
                      <span className="checkout__row-label" id="ticket-quantity">
                        Tickets
                      </span>
                      <div className="stepper">
                        <button
                          type="button"
                          className="stepper__button"
                          aria-label="One ticket fewer"
                          disabled={quantity <= 1}
                          onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                        >
                          <MinusIcon />
                        </button>
                        <output className="stepper__value" aria-labelledby="ticket-quantity" aria-live="polite">
                          {quantity}
                        </output>
                        <button
                          type="button"
                          className="stepper__button"
                          aria-label="One ticket more"
                          disabled={quantity >= MAX_QUANTITY}
                          onClick={() => setQuantity((value) => Math.min(MAX_QUANTITY, value + 1))}
                        >
                          <PlusIcon />
                        </button>
                      </div>
                    </div>
                    <div className="checkout__row checkout__row--total">
                      <span className="checkout__row-label">Total</span>
                      <span className="checkout__total-wrap">
                        <span ref={totalText} className="checkout__total">
                          {formatPrice(total)}
                        </span>
                      </span>
                    </div>
                    <button type="button" className="btn btn--primary btn--block checkout__go" onClick={() => setStep("confirm")}>
                      {quantity === 1 ? "Buy 1 ticket" : `Buy ${quantity} tickets`}
                      <ArrowRightIcon />
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
