"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { StationDepartures } from "./StationDepartures";
import { ArrowRightIcon } from "./ui/icons";
import { layoutNetwork, VIEW, type DataLine } from "./ui/network-geometry";
import { setNetworkState, useNetworkState } from "./ui/network-store";

type Load = { kind: "loading" } | { kind: "ready"; lines: DataLine[] } | { kind: "unavailable" };

/**
 * The network map on the home page (feature 001, RF-01, RF-02). The drawing behind the page shrinks into
 * this section's frame as the page scrolls (`NetworkBackdrop`); then every stop from `core` can be chosen,
 * and the card shows the lines that serve it and its next departures at the local time of Portugal, with a
 * link to all the timetables. Nothing here is invented: names, lines and order come from `/api/network`,
 * the times from the official timetables in `core` (`/api/departures`).
 */
export default function NetworkMapSection() {
  const frame = useRef<HTMLDivElement>(null);
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const { ready, selected } = useNetworkState();
  const layout = useMemo(() => (load.kind === "ready" ? layoutNetwork(load.lines) : null), [load]);
  const stop = layout?.stops.find((item) => item.stopId === selected) ?? null;
  const colours = useMemo(() => Object.fromEntries((layout?.lines ?? []).map((line) => [line.lineId, line.colour])), [layout]);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    fetch("/api/network", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as { lines?: DataLine[] } | null;
        setLoad(response.ok && Array.isArray(body?.lines) && body.lines.length > 0 ? { kind: "ready", lines: body.lines } : { kind: "unavailable" });
      })
      .catch(() => setLoad({ kind: "unavailable" }))
      .finally(() => clearTimeout(timeout));
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  // Hand the data and the frame to the drawing behind the page; take them back when leaving.
  useEffect(() => {
    if (!layout || load.kind !== "ready") return;
    setNetworkState({ layout, lines: load.lines, frame: frame.current, selected: null });
    return () => setNetworkState({ layout: null, lines: null, frame: null, ready: false, selected: null });
  }, [layout, load]);

  const choose = (stopId: string) => setNetworkState({ selected: stopId === selected ? null : stopId });

  return (
    <section className="network-map" aria-labelledby="network-map-heading">
      <div className="network-map__head">
        <h2 id="network-map-heading">Network map</h2>
        <p>Choose a stop to see the lines that serve it.</p>
      </div>

      <div className="network-map__body">
        <aside className="glass glass--card station-card" aria-live="polite">
          {load.kind === "unavailable" ? (
            <p className="station-card__empty">
              The network map is temporarily unavailable.
            </p>
          ) : stop ? (
            <div key={stop.stopId} className="station-card__content">
              <p className="station-card__eyebrow">Stop</p>
              <h3 className={stop.name.length > 16 ? "is-long" : undefined}>{stop.name}</h3>
              <ul className="station-card__tips" aria-label="Lines serving this stop">
                {stop.lines.map((line) => (
                  <li key={line.lineId} title={line.designation} style={{ "--line": line.colour } as CSSProperties}>
                    <span className="visually-hidden">{line.designation}</span>
                  </li>
                ))}
              </ul>
              <StationDepartures key={stop.stopId} stopId={stop.stopId} colours={colours} />
            </div>
          ) : (
            <div key="empty" className="station-card__content">
              <p className="station-card__eyebrow">Stops</p>
              <h3>{load.kind === "loading" ? "Loading the network…" : "Select a stop on the map"}</h3>
              {layout && (
                <p className="station-card__hint">
                  {layout.lines.length} {layout.lines.length === 1 ? "line" : "lines"}, {layout.stops.length} stops.
                </p>
              )}
              {/* The timetables need no stop: the planner lets the visitor choose one there. */}
              <Link className="btn btn--outline departures__more station-card__timetables" href="/timetables">
                See timetables
                <ArrowRightIcon />
              </Link>
            </div>
          )}
        </aside>

        <div ref={frame} className={`network-map__frame${ready ? " is-ready" : ""}`}>
          {layout && (
            <ul className="map-stops" aria-label="Stops">
              {layout.stops.map((item, index) => (
                <li
                  key={item.stopId}
                  style={
                    {
                      left: `${(item.point[0] / VIEW.w) * 100}%`,
                      top: `${(item.point[1] / VIEW.h) * 100}%`,
                      "--n": index,
                    } as CSSProperties
                  }
                >
                  <button
                    type="button"
                    className={`map-stop map-stop--${item.label}${item.interchange ? " map-stop--interchange" : ""}`}
                    aria-label={item.name}
                    aria-pressed={item.stopId === selected}
                    tabIndex={ready ? 0 : -1}
                    onClick={() => choose(item.stopId)}
                  >
                    <span className="map-stop__label">{item.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
