"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { StaffOccupancyAnswer, StaffTrip } from "../../api/staff/occupancy/route";
import { Segmented } from "../../ui/Segmented";

export type BoardLine = {
  lineId: string;
  designation: string;
  colour: string;
  directions: { directionId: string; label: string }[];
};

type Props = { lines: BoardLine[]; today: string };

/** What the board shows; `query` names the selection it belongs to, so a new selection shows "loading". */
type Load =
  | { kind: "loading" }
  | { kind: "ready"; query: string; answer: StaffOccupancyAnswer; at: Date }
  | { kind: "signed-out"; query: string }
  | { kind: "unavailable"; query: string };

/** How often the board asks again while the page is visible (research R-06; FR-009: within 5 seconds). */
export const REFRESH_MS = 3000;

const LEVEL_TEXT = { LOW: "Low", MEDIUM: "Medium", HIGH: "High" } as const;

function percent(trip: StaffTrip): number | null {
  return trip.boardings !== null && trip.capacity ? Math.round((trip.boardings * 100) / trip.capacity) : null;
}

/**
 * The staff occupancy board: line, direction and day, then one row per scheduled trip in departure order.
 * Polls `/api/staff/occupancy` every 3 seconds while the page is visible and keeps the last answer on screen
 * while it refreshes, so rows never flicker.
 */
export function OccupancyBoard({ lines, today }: Props) {
  const [lineId, setLineId] = useState(lines[0].lineId);
  const line = lines.find((item) => item.lineId === lineId) ?? lines[0];
  const [directionId, setDirectionId] = useState(line.directions[0]?.directionId ?? "");
  const [date, setDate] = useState(today);
  const [answered, setLoad] = useState<Load>({ kind: "loading" });

  const direction = line.directions.some((item) => item.directionId === directionId)
    ? directionId
    : (line.directions[0]?.directionId ?? "");
  const query = new URLSearchParams({ lineId, directionId: direction, serviceDate: date }).toString();
  const load: Load = answered.kind !== "loading" && answered.query === query ? answered : { kind: "loading" };

  useEffect(() => {
    if (!direction || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    let controller: AbortController | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;

    const ask = () => {
      controller?.abort();
      controller = new AbortController();
      fetch(`/api/staff/occupancy?${query}`, { cache: "no-store", signal: controller.signal })
        .then(async (response) => {
          if (response.status === 401 || response.status === 403) {
            setLoad({ kind: "signed-out", query });
            return;
          }
          const body = (await response.json().catch(() => null)) as StaffOccupancyAnswer | null;
          setLoad((previous) =>
            response.ok && body && Array.isArray(body.trips)
              ? { kind: "ready", query, answer: body, at: new Date() }
              : previous.kind === "ready" && previous.query === query
                ? previous
                : { kind: "unavailable", query },
          );
        })
        .catch((error: unknown) => {
          if ((error as { name?: string }).name !== "AbortError") {
            setLoad((previous) =>
              previous.kind === "ready" && previous.query === query ? previous : { kind: "unavailable", query },
            );
          }
        });
    };
    const start = () => {
      if (timer) return;
      ask();
      timer = setInterval(ask, REFRESH_MS);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    const onVisibility = () => (document.visibilityState === "visible" ? start() : stop());

    if (document.visibilityState !== "hidden") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [query, direction, date]);

  return (
    <section className="occupancy enter" style={{ ["--i" as string]: 2, "--line": line.colour } as CSSProperties} aria-label="Occupancy board">
      <div className="glass glass--card occupancy__controls">
        <Segmented
          label="Line"
          options={lines.map((item) => ({ value: item.lineId, label: item.designation }))}
          value={lineId}
          onChange={setLineId}
        />
        <div className="occupancy__row">
          <Segmented
            label="Direction"
            options={line.directions.map((item) => ({ value: item.directionId, label: item.label }))}
            value={direction}
            onChange={setDirectionId}
          />
          <label className="occupancy__date">
            <span>Day</span>
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
          </label>
        </div>
        <p className="occupancy__note">
          Counts are boardings only: the system records validations, not passengers leaving, so a count is the number
          of people who boarded the trip, not how many are on board now. Capacity is 80 passengers per trip.
        </p>
      </div>

      <div className="glass glass--card occupancy__board">
        {load.kind === "loading" && <p className="occupancy__status" role="status">Loading trips…</p>}
        {load.kind === "signed-out" && (
          <p className="occupancy__status" role="alert">
            Your session has ended. <a href="/login">Sign in again</a> to see occupancy.
          </p>
        )}
        {load.kind === "unavailable" && (
          <p className="occupancy__status" role="alert">Trips are temporarily unavailable. The board will try again.</p>
        )}
        {load.kind === "ready" && (
          <>
            <div className="occupancy__head">
              <p>
                {load.answer.trips.length} trips ·{" "}
                {load.answer.occupancy === "available"
                  ? `updated ${load.at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`
                  : "occupancy unavailable"}
              </p>
            </div>
            {load.answer.occupancy === "unavailable" && (
              <p className="occupancy__status occupancy__status--warn" role="alert">
                Occupancy is temporarily unavailable. The trips are listed without counts and will update when it
                returns.
              </p>
            )}
            {load.answer.trips.length === 0 ? (
              <p className="occupancy__status">No trips are scheduled on this day.</p>
            ) : (
              <ol className="occupancy__trips">
                {load.answer.trips.map((trip) => {
                  const share = percent(trip);
                  return (
                    <li key={trip.tripId} className="occupancy__trip" data-level={trip.level ?? undefined}>
                      <time className="occupancy__time">{trip.departure}</time>
                      <span className="occupancy__route">
                        {trip.origin} <span aria-hidden="true">→</span>
                        <span className="visually-hidden"> to </span> {trip.destination}
                      </span>
                      <span className="occupancy__count">
                        {trip.boardings === null ? "—" : `${trip.boardings} of ${trip.capacity}`}
                        {share !== null && <span className="occupancy__share"> · {share}%</span>}
                      </span>
                      <span className="occupancy__bar" aria-hidden="true">
                        <span style={{ transform: `scaleX(${Math.min(share ?? 0, 100) / 100})` }} />
                      </span>
                      <span className="occupancy__level">{trip.level ? LEVEL_TEXT[trip.level] : "—"}</span>
                    </li>
                  );
                })}
              </ol>
            )}
          </>
        )}
      </div>
    </section>
  );
}
