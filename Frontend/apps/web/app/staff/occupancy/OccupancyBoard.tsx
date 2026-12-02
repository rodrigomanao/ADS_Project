"use client";

import gsap from "gsap";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { lisbonNow } from "../../../lib/service-day";
import type { StaffOccupancyAnswer, StaffTrip } from "../../api/staff/occupancy/route";
import DatePicker from "../../ui/DatePicker";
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
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

function percent(trip: StaffTrip): number | null {
  return trip.boardings !== null && trip.capacity ? Math.round((trip.boardings * 100) / trip.capacity) : null;
}

function moves(): boolean {
  return typeof window.matchMedia === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * The staff occupancy board (feature 008, US2): the choice on the left (line, direction, day), and on the right the
 * day's profile (one bar per scheduled trip, coloured by level, with the 50% and 85% bounds of TD-04) above one row
 * per trip in departure order. On today's board, trips that have left step back and the next one is marked.
 *
 * Polls `/api/staff/occupancy` every 3 seconds while the page is visible and keeps the last answer on screen while
 * it refreshes, so rows never flicker. Motion (GSAP): a new line, direction or day grows the profile's bars and
 * settles the rows in, a short cascade; a count that changes on a refresh lights its row and grows its bar to the
 * new share. The chosen line floods with its colour from its mark, as the tickets do. None with reduced motion.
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
  const current = answered.kind !== "loading" && answered.query === query;
  // While a new line, direction or day loads, the last board stays on screen, dimmed, so the page never collapses.
  const stale = !current && answered.kind === "ready";
  const load: Load = current || stale ? answered : { kind: "loading" };

  const linesBox = useRef<HTMLFieldSetElement>(null);
  const previousLine = useRef<string | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const shownQuery = useRef<string | null>(null);
  const counts = useRef<Map<string, number | null>>(new Map());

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

  // The chosen line blooms with its colour from its mark at once (ease-out: the click is answered on the first
  // frame); the one left behind fades. Transform and opacity only, so the compositor runs it even while the board
  // below is rebuilt.
  useLayoutEffect(() => {
    const before = previousLine.current;
    previousLine.current = lineId;
    if (!before || before === lineId || !linesBox.current || !moves()) return;
    const dot = (id: string) => linesBox.current?.querySelector<HTMLElement>(`[data-line="${id}"] .bloom__dot`);
    const timeline = gsap.timeline({ defaults: { clearProps: "transform,opacity" } });
    const out = dot(before);
    const into = dot(lineId);
    if (out) timeline.fromTo(out, { scale: 1, opacity: 1 }, { opacity: 0, duration: 0.22, ease: "power1.out" }, 0);
    if (into) timeline.fromTo(into, { scale: 0.05, opacity: 0.4 }, { scale: 1, opacity: 1, duration: 0.5, ease: "power3.out" }, 0);
    return () => {
      timeline.kill();
    };
  }, [lineId]);

  // A new selection: the bars grow and the rows settle in. A refresh: changed rows light up and their bars grow.
  const answer = load.kind === "ready" ? load.answer : null;
  useLayoutEffect(() => {
    if (!answer || !board.current || stale) return;
    const fresh = shownQuery.current !== query;
    shownQuery.current = query;
    const before = counts.current;
    counts.current = new Map(answer.trips.map((trip) => [trip.tripId, trip.boardings]));
    if (!moves()) return;
    const root = board.current;
    const timeline = gsap.timeline();
    if (fresh) {
      const bars = root.querySelectorAll(".day-profile__bar > span");
      const rows = Array.from(root.querySelectorAll(".occupancy__trip")).slice(0, 24);
      timeline.fromTo(
        bars,
        { scaleY: 0 },
        { scaleY: 1, duration: 0.6, ease: "power3.out", stagger: { amount: 0.45 }, clearProps: "transform" },
        0,
      );
      timeline.fromTo(
        rows,
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, duration: 0.45, ease: "power3.out", stagger: 0.025, clearProps: "opacity,transform" },
        0.08,
      );
      timeline.fromTo(
        root.querySelectorAll(".occupancy__bar > span"),
        { scaleX: 0 },
        { scaleX: (_, element: HTMLElement) => Number(element.dataset.share ?? 0), duration: 0.7, ease: "power3.out" },
        0.15,
      );
    } else {
      for (const trip of answer.trips) {
        const was = before.get(trip.tripId);
        if (was === undefined || was === trip.boardings) continue;
        const row = root.querySelector<HTMLElement>(`.occupancy__trip[data-trip="${CSS.escape(trip.tripId)}"]`);
        if (!row) continue;
        timeline.fromTo(
          row,
          { backgroundColor: "rgba(242, 165, 45, 0.32)" },
          { backgroundColor: "rgba(242, 165, 45, 0)", duration: 1.6, delay: 0.5, ease: "power2.out", clearProps: "backgroundColor" },
          0,
        );
        const fill = row.querySelector<HTMLElement>(".occupancy__bar > span");
        const share = Number(fill?.dataset.share ?? 0);
        const old = was && trip.capacity ? Math.min(was / trip.capacity, 1) : 0;
        if (fill) timeline.fromTo(fill, { scaleX: old }, { scaleX: share, duration: 0.8, ease: "power3.out" }, 0);
        const column = root.querySelector<HTMLElement>(`.day-profile__bar[data-trip="${CSS.escape(trip.tripId)}"] > span`);
        if (column) timeline.fromTo(column, { scaleY: 0.4 }, { scaleY: 1, duration: 0.6, ease: "power3.out", clearProps: "transform" }, 0);
      }
    }
    return () => {
      timeline.kill();
    };
  }, [answer, query, stale]);

  const now = date === today ? lisbonNow().minutes : null;
  const firstDeparture = answer?.trips[0] ? minutesOf(answer.trips[0].departure) : 0;
  const isPast = (trip: StaffTrip) =>
    now !== null && minutesOf(trip.departure) >= firstDeparture && minutesOf(trip.departure) < now;
  const nextTrip = now === null ? null : (answer?.trips.find((trip) => !isPast(trip))?.tripId ?? null);
  const counted = answer?.trips.filter((trip) => (trip.boardings ?? 0) > 0) ?? [];
  const busiest = counted.reduce<StaffTrip | null>(
    (best, trip) => (best === null || (trip.boardings ?? 0) > (best.boardings ?? 0) ? trip : best),
    null,
  );
  const direction_ = line.directions.find((item) => item.directionId === direction);

  return (
    <div className="occupancy">
      <section
        className="glass glass--card occupancy__controls enter"
        style={{ "--i": 2, "--line": line.colour } as CSSProperties}
        aria-label="Choose the trips"
      >
        <fieldset ref={linesBox} className="board-lines">
          <legend className="occupancy__label">Line</legend>
          {lines.map((item) => (
            <label
              key={item.lineId}
              className={`board-line${item.lineId === lineId ? " is-chosen" : ""}`}
              data-line={item.lineId}
              style={{ "--line": item.colour } as CSSProperties}
            >
              <span className="bloom" aria-hidden="true">
                <span className="bloom__dot" />
              </span>
              <input
                type="radio"
                name="board-line"
                className="visually-hidden"
                value={item.lineId}
                checked={item.lineId === lineId}
                onChange={() => setLineId(item.lineId)}
              />
              <span className="board-line__mark" aria-hidden="true" />
              <span className="board-line__name">{item.designation}</span>
            </label>
          ))}
        </fieldset>
        <div className="occupancy__field">
          <span className="occupancy__label" aria-hidden="true">
            Direction
          </span>
          <Segmented
            label="Direction"
            options={line.directions.map((item) => ({ value: item.directionId, label: item.label }))}
            value={direction}
            onChange={setDirectionId}
          />
        </div>
        <DatePicker label="Day" value={date} today={today} onChange={setDate} />
        <p className="occupancy__note">
          Counts are boardings only: the system records validations, not passengers leaving, so a count is the number
          of people who boarded the trip, not how many are on board now. Capacity is 80 passengers per trip.
        </p>
      </section>

      <section
        ref={board}
        className={`occupancy__board enter${stale ? " is-stale" : ""}`}
        style={{ "--i": 3 } as CSSProperties}
        aria-label="Occupancy board"
        aria-busy={stale}
      >
        <header className="occupancy__head" style={{ "--line": line.colour } as CSSProperties}>
          <h2 className="occupancy__title">
            <span className="board-line__mark" aria-hidden="true" />
            {line.designation}
            <span className="occupancy__towards">{direction_?.label}</span>
          </h2>
          {load.kind === "ready" && (
            <p className="occupancy__meta">
              {load.answer.trips.length} trips ·{" "}
              {load.answer.occupancy === "available" ? (
                <span className="occupancy__live">
                  updated {load.at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                </span>
              ) : (
                "occupancy unavailable"
              )}
            </p>
          )}
        </header>

        {load.kind === "loading" && (
          <div className="glass glass--card occupancy__panel">
            <p className="occupancy__status" role="status">
              Loading trips…
            </p>
          </div>
        )}
        {load.kind === "signed-out" && (
          <div className="glass glass--card occupancy__panel">
            <p className="occupancy__status" role="alert">
              Your session has ended. <a href="/login">Sign in again</a> to see occupancy.
            </p>
          </div>
        )}
        {load.kind === "unavailable" && (
          <div className="glass glass--card occupancy__panel">
            <p className="occupancy__status" role="alert">
              Trips are temporarily unavailable. The board will try again.
            </p>
          </div>
        )}
        {load.kind === "ready" && (
          <>
            {load.answer.occupancy === "unavailable" && (
              <p className="occupancy__status occupancy__status--warn" role="alert">
                Occupancy is temporarily unavailable. The trips are listed without counts and will update when it
                returns.
              </p>
            )}
            {load.answer.trips.length === 0 ? (
              <div className="glass glass--card occupancy__panel">
                <p className="occupancy__status">No trips are scheduled on this day.</p>
              </div>
            ) : (
              <>
                {load.answer.occupancy === "available" && (
                  <div className="glass glass--card day-profile" aria-hidden="true">
                    <div className="day-profile__head">
                      <span className="occupancy__label">Day profile</span>
                      <span className="day-profile__summary">
                        {counted.length === 0
                          ? "No boardings yet"
                          : `${counted.length} of ${load.answer.trips.length} trips with boardings${
                              busiest ? ` · busiest ${busiest.departure}, ${percent(busiest)}%` : ""
                            }`}
                      </span>
                    </div>
                    <div className="day-profile__chart">
                      <span className="day-profile__bound" style={{ bottom: "85%" }} data-label="85%" />
                      <span className="day-profile__bound" style={{ bottom: "50%" }} data-label="50%" />
                      {load.answer.trips.map((trip) => (
                        <span
                          key={trip.tripId}
                          className="day-profile__bar"
                          data-trip={trip.tripId}
                          data-level={trip.level ?? undefined}
                          data-past={isPast(trip) || undefined}
                          title={`${trip.departure} · ${trip.boardings ?? 0} of ${trip.capacity ?? 80}`}
                        >
                          <span style={{ height: `${Math.max(Math.min(percent(trip) ?? 0, 100), 1.5)}%` }} />
                        </span>
                      ))}
                    </div>
                    <div className="day-profile__axis">
                      <span>{load.answer.trips[0].departure}</span>
                      <span>{load.answer.trips[Math.floor(load.answer.trips.length / 2)].departure}</span>
                      <span>{load.answer.trips[load.answer.trips.length - 1].departure}</span>
                    </div>
                  </div>
                )}
                <div className="glass glass--card occupancy__panel">
                  <ol className="occupancy__trips">
                    {load.answer.trips.map((trip) => {
                      const share = percent(trip);
                      return (
                        <li
                          key={trip.tripId}
                          className="occupancy__trip"
                          data-trip={trip.tripId}
                          data-level={trip.level ?? undefined}
                          data-past={isPast(trip) || undefined}
                          data-next={trip.tripId === nextTrip || undefined}
                        >
                          <time className="occupancy__time">{trip.departure}</time>
                          <span className="occupancy__route">
                            {trip.origin} <span aria-hidden="true">→</span>
                            <span className="visually-hidden"> to </span> {trip.destination}
                            {trip.tripId === nextTrip && <span className="occupancy__next">Next</span>}
                          </span>
                          <span className="occupancy__count">
                            {trip.boardings === null ? "—" : `${trip.boardings} of ${trip.capacity}`}
                            {share !== null && <span className="occupancy__share"> · {share}%</span>}
                          </span>
                          <span className="occupancy__bar" aria-hidden="true">
                            <span
                              data-share={Math.min(share ?? 0, 100) / 100}
                              style={{ transform: `scaleX(${Math.min(share ?? 0, 100) / 100})` }}
                            />
                          </span>
                          <span className="occupancy__level">{trip.level ? LEVEL_TEXT[trip.level] : "—"}</span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
