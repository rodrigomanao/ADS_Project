"use client";

import gsap from "gsap";
import { Flip } from "gsap/Flip";
import Link from "next/link";
import { useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import type { CoreResult, NetworkLine } from "../lib/core-api";
import type { DataLine } from "./ui/network-geometry";
import { useNetworkState } from "./ui/network-store";

gsap.registerPlugin(Flip);

type Props = {
  result: CoreResult<NetworkLine[]>;
};

const COLOURS = ["var(--line-red)", "var(--line-blue)", "var(--line-green)"];
const colourOf = (index: number) => COLOURS[index] ?? "var(--ink)";
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * The available lines (feature 001, T007). Each card has a "View stops" link to the line's stops page.
 * When the page already holds the network (loaded by the map above), the link opens the line on top of
 * the page instead: the card grows out of its place into a panel (GSAP Flip, a modal `<dialog>`), draws
 * the line with its stops in `core`'s order and marks where other lines also stop. Escape, the close
 * button or a click outside the panel shrink it back into its card. Without that data, or without
 * JavaScript, the link simply goes to the stops page.
 */
export function AvailableLines({ result }: Props) {
  const { lines: network } = useNetworkState();
  const [open, setOpen] = useState<string | null>(null);
  const [openDirection, setOpenDirection] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<HTMLAnchorElement | null>(null);
  const fromCard = useRef<Flip.FlipState | null>(null);
  const switcher = useRef<HTMLDivElement>(null);


  // Opening: show the dialog, then grow the panel out of the card it came from.
  useLayoutEffect(() => {
    const box = dialog.current;
    if (!open || !box) return;
    if (!box.open) {
      if (typeof box.showModal === "function") box.showModal();
      else box.setAttribute("open", "");
    }
    const state = fromCard.current;
    fromCard.current = null;
    const grown = panel.current;
    if (state && grown && !reducedMotion()) {
      // While the panel grows from the card it is narrower than the route inside it: nothing may scroll then (a
      // scrollbar flashed under it), and the focus on "Close" must not scroll it sideways (Safari did, and cut the
      // title on the left). 2026-12-04, @rodrigomanao.
      grown.classList.add("is-growing");
      const keepStill = () => {
        grown.scrollLeft = 0;
      };
      Flip.from(state, {
        targets: grown,
        duration: 0.55,
        ease: "power3.inOut",
        absolute: true,
        onUpdate: keepStill,
        onComplete: () => {
          grown.classList.remove("is-growing");
          keepStill();
        },
      });
    }
  }, [open]);

  // The direction switch: a pill in the line's colour slides under the chosen direction. Declared after the
  // effect that opens the dialog: a closed dialog has no layout, so measuring first gave a pill of size 0.
  useLayoutEffect(() => {
    const group = switcher.current;
    const chosen = group?.querySelector<HTMLElement>('button[aria-pressed="true"]');
    if (!group || !chosen) return;
    group.style.setProperty("--pill-x", `${chosen.offsetLeft}px`);
    group.style.setProperty("--pill-y", `${chosen.offsetTop}px`);
    group.style.setProperty("--pill-w", `${chosen.offsetWidth}px`);
    group.style.setProperty("--pill-h", `${chosen.offsetHeight}px`);
    // No slide on the first placement, only when the passenger switches.
    const frame = requestAnimationFrame(() => group.classList.add("is-ready"));
    return () => cancelAnimationFrame(frame);
  }, [open, openDirection]);

  if (result.kind !== "success" || result.data.length === 0) {
    const message =
      result.kind === "unavailable"
        ? "Line information is temporarily unavailable."
        : result.kind === "success"
          ? "No lines are currently available."
          : "Could not load the available lines.";

    return (
      <section className="network-lines" aria-labelledby="available-lines-heading">
        <h2 className="network-lines__title" id="available-lines-heading">
          Available lines
        </h2>
        {result.kind === "success" ? (
          <p className="network-lines__state">{message}</p>
        ) : (
          <p className="network-lines__state" role="alert">
            {message}
          </p>
        )}
      </section>
    );
  }

  // Opens the line in its first direction; the dialog lets the passenger switch direction. A line without
  // directions (older data) is shown with its whole-line stops.
  const show = (event: MouseEvent<HTMLAnchorElement>, lineId: string) => {
    const line = network?.find((item) => item.lineId === lineId);
    const directionId = line?.directions?.[0]?.directionId ?? null;
    const loaded = directionId === null ? (line?.stops.length ?? 0) > 0 : true;
    if (
      !loaded ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey
    ) return;
    event.preventDefault();
    opener.current = event.currentTarget;
    const card = event.currentTarget.closest<HTMLElement>("[data-flip-id]");
    if (card) fromCard.current = Flip.getState(card);
    setOpenDirection(directionId);
    setOpen(lineId);
  };

  // Closing: shrink the panel back into its card, then close the dialog and return focus to the link.
  const hide = () => {
    const box = dialog.current;
    const card = document.querySelector<HTMLElement>(`[data-flip-id="card-${open}"]:not(.line-dialog__panel)`);
    const finish = () => {
      if (box?.open && typeof box.close === "function") box.close();
      box?.removeAttribute("open");
      setClosing(false);
      setOpen(null);
      setOpenDirection(null);
      opener.current?.focus();
    };
    if (!panel.current || !card || reducedMotion()) return finish();
    setClosing(true);
    const state = Flip.getState(panel.current);
    // zIndex: the card flies back over the cards next to it, not behind them.
    Flip.from(state, { targets: card, duration: 0.45, ease: "power3.inOut", absolute: true, zIndex: 40, onComplete: finish });
    gsap.to(panel.current, { opacity: 0, duration: 0.2, ease: "power2.out" });
  };

  const openIndex = result.data.findIndex((line) => line.lineId === open);
  const openLine = openIndex >= 0 ? result.data[openIndex] : null;
  const dataLine = network?.find((item) => item.lineId === open) ?? null;
  const detail =
    openDirection === null
      ? dataLine && dataLine.stops.length > 0
        ? dataLine
        : null
      : (dataLine?.directions?.find((direction) => direction.directionId === openDirection) ?? null);
  const selectedLine = dataLine && detail ? { ...dataLine, stops: detail.stops } : null;
  const loadedLine = (lineId: string) => {
    const line = network?.find((item) => item.lineId === lineId);
    return Boolean(line && ((line.directions?.length ?? 0) > 0 || line.stops.length > 0));
  };

  return (
    <section className="network-lines" aria-labelledby="available-lines-heading">
      <h2 className="network-lines__title" id="available-lines-heading">
        Available lines
      </h2>
      <ul className="network-lines__list">
        {result.data.map((line, index) => {
          return (
            <li key={line.lineId} style={{ "--line": colourOf(index) } as CSSProperties}>
              <article
                className="glass glass--card network-lines__card"
                data-flip-id={`card-${line.lineId}`}
                style={{ visibility: open === line.lineId && !closing ? "hidden" : undefined }}
              >
                <h3>
                  <span className="network-lines__swatch" aria-hidden="true" />
                  {line.designation}
                </h3>
                {/* One action per line; the direction is chosen inside the dialog (or on the stops page
                    without JavaScript). */}
                <Link
                  aria-label={`View stops for ${line.designation}`}
                  aria-haspopup={loadedLine(line.lineId) ? "dialog" : undefined}
                  className="btn btn--outline"
                  href={`/lines/${encodeURIComponent(line.lineId)}/stops`}
                  onClick={(event) => show(event, line.lineId)}
                >
                  View stops
                </Link>
              </article>
            </li>
          );
        })}
      </ul>

      <dialog
        ref={dialog}
        className={`line-dialog${closing ? " is-closing" : ""}`}
        aria-labelledby="line-dialog-title"
        onCancel={(event) => {
          event.preventDefault();
          hide();
        }}
        onClick={(event) => {
          if (event.target === dialog.current) hide();
        }}
      >
        {openLine && detail && selectedLine && (
          <article
            ref={panel}
            className="glass glass--card line-dialog__panel"
            data-flip-id={`card-${openLine.lineId}`}
            style={{ "--line": colourOf(openIndex) } as CSSProperties}
          >
            <header className="line-dialog__head">
              <h3 id="line-dialog-title">
                <span className="network-lines__swatch" aria-hidden="true" />
                {openLine.designation}
              </h3>
              <button type="button" className="btn btn--outline line-dialog__close" onClick={hide} autoFocus>
                Close
              </button>
            </header>
            {(dataLine?.directions?.length ?? 0) > 1 && (
              <div ref={switcher} className="line-dialog__directions" role="group" aria-label="Direction">
                <span className="line-dialog__pill" aria-hidden="true" />
                {dataLine!.directions!.map((direction) => (
                  <button
                    key={direction.directionId}
                    type="button"
                    aria-label={`${direction.originLabel} to ${direction.destinationLabel}`}
                    aria-pressed={direction.directionId === openDirection}
                    onClick={() => setOpenDirection(direction.directionId)}
                  >
                    To {direction.destinationLabel}
                  </button>
                ))}
              </div>
            )}
            <LineRoute key={openDirection ?? "line"} id={`route-${openLine.lineId}`} line={selectedLine} network={network ?? []} />
          </article>
        )}
      </dialog>
    </section>
  );
}

/**
 * The whole line in `core`'s order: left to right for a short line, top to bottom for a long one. Other
 * lines are shown only where they join or leave this one (where a passenger can change).
 */
function LineRoute({ id, line, network }: { id: string; line: DataLine; network: DataLine[] }) {
  const serves = (other: DataLine, index: number) =>
    index >= 0 && index < line.stops.length && other.stops.some((item) => item.stopId === line.stops[index].stopId);
  return (
    <div id={id} className={`line-route${line.stops.length > 12 ? " line-route--long" : ""}`}>
      <p className="line-route__summary">
        {line.stops.length} {line.stops.length === 1 ? "stop" : "stops"}, from {line.stops[0]?.name} to {line.stops[line.stops.length - 1]?.name}.
      </p>
      <div className="line-route__scroll">
        <ol className="line-route__stops" style={{ "--count": line.stops.length } as CSSProperties}>
          {line.stops.map((stop, index) => {
            const others = network
              .map((other, otherIndex) => ({ other, colour: colourOf(otherIndex) }))
              .filter(
                ({ other }) =>
                  other.lineId !== line.lineId &&
                  serves(other, index) &&
                  ((index > 0 && !serves(other, index - 1)) || (index < line.stops.length - 1 && !serves(other, index + 1))),
              );
            return (
              <li key={stop.stopId} style={{ "--n": index } as CSSProperties}>
                <span className={`line-route__dot${others.length ? " line-route__dot--interchange" : ""}`} aria-hidden="true" />
                <span className="line-route__name">{stop.name}</span>
                {others.length > 0 && (
                  <span className="line-route__also">
                    {others.map(({ other, colour }) => (
                      <span key={other.lineId} style={{ "--line": colour } as CSSProperties}>
                        {other.designation}
                      </span>
                    ))}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
