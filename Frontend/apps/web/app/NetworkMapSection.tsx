"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { NoticesAnswer } from "./api/network/notices/route";
import { MapClosures } from "./MapClosures";
import { ServiceNotices, type NoticesLoad } from "./ServiceNotices";
import { StationDepartures } from "./StationDepartures";
import { TRIAL_NEW, useTrialNetwork, useTrialTimetables, withTrialNetwork } from "../lib/trial-network";
import { ArrowRightIcon } from "./ui/icons";
import { layoutNetwork, VIEW, type DataLine } from "./ui/network-geometry";
import { setNetworkState, useNetworkState } from "./ui/network-store";

/** Times of the network, at the local time of Portugal. */
const CLOCK = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit" });

type Load = { kind: "loading" } | { kind: "ready"; lines: DataLine[] } | { kind: "unavailable" };

/**
 * The network map on the home page (feature 001, RF-01, RF-02). The drawing behind the page shrinks into
 * this section's frame as the page scrolls (`NetworkBackdrop`); then every stop from `core` can be chosen,
 * and the card shows the lines that serve it and its next departures at the local time of Portugal, with a
 * link to all the timetables. Nothing here is invented: names, lines and order come from `/api/network`,
 * the times from the official timetables in `core` (`/api/departures`).
 *
 * A staff member's trial changes to the network (`lib/trial-network.ts`, never saved) are drawn on this browser
 * only, with a note saying so; a stop that exists only in the trial has no times.
 */
export default function NetworkMapSection() {
  const frame = useRef<HTMLDivElement>(null);
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [notices, setNotices] = useState<NoticesLoad>({ kind: "loading" });
  const { ready, selected } = useNetworkState();
  const trial = useTrialNetwork();
  const trialTimetables = useTrialTimetables();
  const timesOnTrial = Object.keys(trialTimetables).length > 0;
  const trying = load.kind === "ready" && Object.keys(trial).length > 0;
  const lines = useMemo(() => (load.kind === "ready" ? withTrialNetwork(load.lines, trial) : null), [load, trial]);
  const layout = useMemo(() => (lines ? layoutNetwork(lines) : null), [lines]);
  // A stop that lines place in different spots has one marker per spot; the card lists every line that serves it.
  const markers = layout?.stops.filter((item) => item.stopId === selected) ?? [];
  const stop = markers.length ? { ...markers[0], lines: markers.flatMap((item) => item.lines) } : null;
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

  // Today's service notices and closed stops (feature 004), asked again every minute.
  useEffect(() => {
    let controller: AbortController | null = null;
    const ask = () => {
      controller?.abort();
      controller = new AbortController();
      fetch("/api/network/notices", { cache: "no-store", signal: controller.signal })
        .then(async (response) => {
          const body = (await response.json().catch(() => null)) as NoticesAnswer | null;
          setNotices(response.ok && body && Array.isArray(body.notices) ? { kind: "ready", answer: body } : { kind: "unavailable" });
        })
        .catch((error: unknown) => {
          if ((error as { name?: string }).name !== "AbortError") setNotices({ kind: "unavailable" });
        });
    };
    ask();
    const timer = setInterval(ask, 60_000);
    return () => {
      clearInterval(timer);
      controller?.abort();
    };
  }, []);
  const closed = notices.kind === "ready" ? notices.answer.closed : [];
  const closedHere = (stopId: string) => closed.filter((item) => item.stopId === stopId);
  const stopName = (stopId: string) => layout?.stops.find((item) => item.stopId === stopId)?.name ?? stopId;

  // Hand the data and the frame to the drawing behind the page; take them back when leaving.
  useEffect(() => {
    if (!layout || !lines) return;
    setNetworkState({ layout, lines, frame: frame.current, selected: null });
    return () => setNetworkState({ layout: null, lines: null, frame: null, ready: false, selected: null });
  }, [layout, lines]);

  const choose = (stopId: string) => setNetworkState({ selected: stopId === selected ? null : stopId });

  return (
    <section className="network-map" aria-labelledby="network-map-heading">
      <div className="network-map__head">
        <h2 id="network-map-heading">Network map</h2>
        <p>Choose a stop to see the lines that serve it.</p>
        {trying && (
          <p className="notice notice--info">
            This map shows your trial changes to the network. They are not saved and only this browser sees them;
            discard them in the staff network page.
          </p>
        )}
      </div>

      <div className="network-map__body">
        <aside className="glass glass--card station-card" aria-live="polite">
          {load.kind === "unavailable" ? (
            <p className="station-card__empty">
              The network map is temporarily unavailable.
            </p>
          ) : stop ? (
            <div key={stop.stopId} className="station-card__content station-card__content--stop">
              <p className="station-card__eyebrow">Stop</p>
              <h3 className={stop.name.length > 16 ? "is-long" : undefined}>{stop.name}</h3>
              <ul className="station-card__tips" aria-label="Lines serving this stop">
                {stop.lines.map((line) => (
                  <li key={line.lineId} title={line.designation} style={{ "--line": line.colour } as CSSProperties}>
                    <span className="visually-hidden">{line.designation}</span>
                  </li>
                ))}
              </ul>
              {closedHere(stop.stopId).length > 0 && (
                <p className="station-card__closed" role="status">
                  Not served
                  {closedHere(stop.stopId).some((item) => item.lineId === null)
                    ? ""
                    : ` by ${closedHere(stop.stopId)
                        .map((item) => layout?.lines.find((line) => line.lineId === item.lineId)?.designation ?? item.lineId)
                        .join(", ")}`}{" "}
                  until{" "}
                  {CLOCK.format(new Date(closedHere(stop.stopId)[0].until))}
                  .
                </p>
              )}
              {stop.stopId.startsWith(TRIAL_NEW) && !timesOnTrial ? (
                <p className="station-card__hint">Trial stop: it is not saved and has no times yet.</p>
              ) : (
                <>
                  {stop.stopId.startsWith(TRIAL_NEW) && <p className="station-card__hint">Trial stop: it is not saved; its times are your trial times.</p>}
                  <StationDepartures key={stop.stopId} stopId={stop.stopId} colours={colours} trialTimetables={timesOnTrial ? trialTimetables : undefined} />
                </>
              )}
            </div>
          ) : (
            <div key="empty" className="station-card__content station-card__content--today">
              <p className="station-card__eyebrow">Service today</p>
              <h3>{load.kind === "loading" ? "Loading the network…" : "Select a stop on the map"}</h3>
              {layout && (
                <p className="station-card__hint">
                  {layout.lines.length} {layout.lines.length === 1 ? "line" : "lines"}, {layout.stops.length} stops.
                </p>
              )}
              {/* Before a stop is chosen, the card says what changes today on the network (feature 004). */}
              <ServiceNotices load={notices} lines={layout?.lines ?? []} stopName={stopName} />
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
            <MapClosures layout={layout} closed={closed} />
          )}
          {layout && (
            <ul className="map-stops" aria-label="Stops">
              {layout.stops.map((item, index) => (
                <li
                  key={item.key}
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
                    className={`map-stop map-stop--${item.label}${item.interchange ? " map-stop--interchange" : ""}${
                      closedHere(item.stopId).length > 0 ? " map-stop--closed" : ""
                    }`}
                    aria-label={closedHere(item.stopId).length > 0 ? `${item.name}, not served now` : item.name}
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
