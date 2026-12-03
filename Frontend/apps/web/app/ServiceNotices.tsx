"use client";

import gsap from "gsap";
import { useLayoutEffect, useRef, type CSSProperties } from "react";
import type { NoticesAnswer, ServiceNotice } from "./api/network/notices/route";

export type NoticesLoad = { kind: "loading" } | { kind: "ready"; answer: NoticesAnswer } | { kind: "unavailable" };

type Props = {
  load: NoticesLoad;
  /** Line colours and names, and stop names, from the map's layout. */
  lines: { lineId: string; designation: string; colour: string }[];
  stopName: (stopId: string) => string;
};

const TYPE = {
  DELAY: "Delay",
  CANCELLATION: "Cancellation",
  DIVERSION: "Diversion",
  STOP: "Stop closed",
} as Record<string, string>;

const CLOCK = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit" });
const DAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", day: "numeric", month: "short" });

function moves(): boolean {
  return typeof window.matchMedia === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** "until 12:00", "from 14:00 until 16:00", or with the day when it is not today. */
function when(notice: ServiceNotice, now = new Date()): string {
  const start = new Date(notice.periodStart);
  const end = new Date(notice.periodEnd);
  const sameDay = (date: Date) => DAY.format(date) === DAY.format(now);
  const at = (date: Date) => (sameDay(date) ? CLOCK.format(date) : `${DAY.format(date)}, ${CLOCK.format(date)}`);
  return start > now ? `From ${at(start)} until ${at(end)}` : `Until ${at(end)}`;
}

/** What the disruption does, in a few words. */
function what(notice: ServiceNotice, stopName: (stopId: string) => string): string {
  const stops = notice.stopIds.map(stopName);
  const list = stops.length > 3 ? `${stops.slice(0, 3).join(", ")} and ${stops.length - 3} more` : stops.join(", ");
  switch (notice.type) {
    case "DELAY":
      return notice.delayMinutes
        ? `Up to ${notice.delayMinutes} min late${notice.delayedTrips > 1 ? ` · ${notice.delayedTrips} trips` : ""}`
        : "Trips run late";
    case "CANCELLATION":
      return notice.cancelledTrips === 1 ? "1 trip cancelled" : `${notice.cancelledTrips} trips cancelled`;
    case "DIVERSION":
      return list ? `Not serving ${list}` : "Trips are diverted";
    case "STOP":
      return list ? `${list} not served` : "A stop is not served";
    default:
      return "Service change";
  }
}

/**
 * Today's service notices in the map's stop card, before a stop is chosen (feature 004, FR-017): each disruption
 * with its type, the lines it touches, what it does and until when. "Good service" when there is none; a clear
 * message when they cannot be known (FR-019). The notices settle in once, a short GSAP cascade.
 */
export function ServiceNotices({ load, lines, stopName }: Props) {
  const list = useRef<HTMLUListElement>(null);
  const count = load.kind === "ready" ? load.answer.notices.length : 0;

  useLayoutEffect(() => {
    if (!list.current || count === 0 || !moves()) return;
    const tween = gsap.from(list.current.children, {
      opacity: 0,
      y: 10,
      duration: 0.45,
      ease: "power3.out",
      stagger: 0.06,
      clearProps: "opacity,transform",
    });
    return () => {
      tween.revert();
    };
  }, [count]);

  if (load.kind === "loading") return <p className="station-card__hint">Checking today&apos;s service…</p>;
  if (load.kind === "unavailable") {
    return <p className="station-card__hint">Service notices are temporarily unavailable.</p>;
  }
  if (count === 0) {
    return (
      <p className="service-good">
        <span className="service-good__dot" aria-hidden="true" />
        Good service on all lines.
      </p>
    );
  }
  return (
    <ul ref={list} className="service-notices" aria-label="Service notices today">
      {load.answer.notices.map((notice) => (
        <li key={notice.disruptionId} className="service-notice" data-type={notice.type}>
          <div className="service-notice__head">
            <span className="service-notice__type">{TYPE[notice.type] ?? "Notice"}</span>
            <span className="service-notice__lines">
              {notice.lineIds.map((lineId) => {
                const line = lines.find((item) => item.lineId === lineId);
                return (
                  <span
                    key={lineId}
                    className="service-notice__line"
                    title={line?.designation}
                    style={{ "--line": line?.colour ?? "var(--ink)" } as CSSProperties}
                  >
                    <span className="visually-hidden">{line?.designation ?? lineId}</span>
                  </span>
                );
              })}
            </span>
          </div>
          <p className="service-notice__what">{what(notice, stopName)}</p>
          <p className="service-notice__when">{when(notice)}</p>
          {notice.notice && <p className="service-notice__text">{notice.notice}</p>}
        </li>
      ))}
    </ul>
  );
}
