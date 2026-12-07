"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import type { DeparturesAnswer } from "../lib/departures";
import { ArrowRightIcon } from "./ui/icons";
import { Cancelled, ExpectedTime, NotServed, Notices, ServiceChangesUnknown } from "./ui/DisruptionMarks";
import { QuickUse } from "./QuickUse";
import { OccupancyTag } from "./ui/OccupancyTag";

type Props = {
  stopId: string;
  /** Colour of each line on the map, by line id. */
  colours: Record<string, string>;
  /** Offer "Quick use" of a ticket on the next departure (007); the map's stop card. */
  quickUse?: boolean;
};

type Load = { kind: "loading" } | { kind: "ready"; answer: DeparturesAnswer } | { kind: "unavailable" };

const REFRESH_MS = 60_000;

export const waitText = (minutes: number) =>
  minutes <= 0 ? "now" : minutes < 60 ? `in ${minutes} min` : `in ${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;

/**
 * The next three departures from a stop at the local time of Portugal (feature 003, RF-03), from the official
 * timetables in `core`. Refreshed every minute while the card is open. Give it `key={stopId}` so another
 * stop starts from the loading state.
 */
export function StationDepartures({ stopId, colours, quickUse = false }: Props) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    const fetchDepartures = () =>
      fetch(`/api/departures?stopId=${encodeURIComponent(stopId)}`, { cache: "no-store", signal: controller.signal })
        .then(async (response) => {
          const body = (await response.json().catch(() => null)) as DeparturesAnswer | null;
          if (!alive) return;
          setLoad(response.ok && body && Array.isArray(body.departures) ? { kind: "ready", answer: body } : { kind: "unavailable" });
        })
        .catch(() => alive && !controller.signal.aborted && setLoad({ kind: "unavailable" }));
    fetchDepartures();
    const timer = setInterval(fetchDepartures, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(timer);
      controller.abort();
    };
  }, [stopId]);

  // The next departure a ticket can be used on: neither cancelled nor skipping this stop.
  const next =
    load.kind === "ready"
      ? (load.answer.departures.find((item) => !item.marks?.cancelled && !item.marks?.notServedStopIds.includes(stopId)) ?? null)
      : null;

  return (
    <div className="departures">
      <p className="station-card__label">Next departures</p>
      {load.kind === "loading" && (
        <ul className="departures__list" aria-busy="true" aria-label="Loading departures">
          {[0, 1, 2].map((n) => (
            <li key={n} className="departures__row departures__row--skeleton" style={{ "--n": n } as CSSProperties} />
          ))}
        </ul>
      )}
      {load.kind === "unavailable" && <p className="station-card__hint">Departures are temporarily unavailable.</p>}
      {load.kind === "ready" && load.answer.changesUnknown && <ServiceChangesUnknown />}
      {load.kind === "ready" &&
        (load.answer.departures.length === 0 ? (
          <p className="station-card__hint">No more departures from this stop today.</p>
        ) : (
          <ol className="departures__list">
            {load.answer.departures.map((departure, n) => (
              <li
                key={`${departure.tripId}-${departure.time}`}
                className="departures__row"
                style={{ "--line": colours[departure.lineId] ?? "var(--ink)", "--n": n } as CSSProperties}
              >
                <span className="departures__tip" aria-hidden="true" />
                <span className="departures__to">
                  <span className="visually-hidden">{departure.designation}, </span>
                  To {departure.destination} <Cancelled marks={departure.marks} /> <NotServed marks={departure.marks} stopId={stopId} />
                  <Notices notices={departure.marks?.notices} />
                </span>
                <span className="departures__when">
                  <time className="departures__time">{departure.time}</time>
                  <ExpectedTime marks={departure.marks} stopId={stopId} time={departure.time} />
                  <span className="departures__wait">
                    {!departure.marks?.cancelled && !departure.marks?.notServedStopIds.includes(stopId) && waitText(departure.inMinutes)}
                    <OccupancyTag level={departure.level} />
                  </span>
                </span>
              </li>
            ))}
          </ol>
        ))}
      <Link className="btn btn--outline departures__more" href={`/timetables?from=${encodeURIComponent(stopId)}`}>
        See all timetables
        <ArrowRightIcon />
      </Link>
      {quickUse && load.kind === "ready" && <QuickUse stopId={stopId} next={next} />}
      {/* While the departures load, quick use's place is kept, so nothing above it moves when it comes. */}
      {quickUse && load.kind === "loading" && <div className="quick-use__placeholder" aria-hidden="true" />}
    </div>
  );
}
