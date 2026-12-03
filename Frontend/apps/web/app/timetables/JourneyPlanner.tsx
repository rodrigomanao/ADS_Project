"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import type { ServiceDayType } from "../../lib/core-api";
import { delayAt } from "../../lib/disruption-effects";
import type { Journey } from "../../lib/journeys";
import { lisbonNow, serviceDayOf } from "../../lib/service-day";
import { TRIAL_NEW, useTrialNetwork, useTrialTimetables, type TrialNetwork } from "../../lib/trial-network";
import type { JourneysAnswer } from "../api/journeys/route";
import { waitText } from "../StationDepartures";
import { Cancelled, ExpectedTime, NotServed, Notices, ServiceChangesUnknown } from "../ui/DisruptionMarks";
import { OccupancyTag } from "../ui/OccupancyTag";
import { Segmented } from "../ui/Segmented";

export type PlannerStop = { stopId: string; name: string; lineIds: string[] };
export type PlannerLine = { lineId: string; designation: string; colour: string };
export type QuickTrip = { from: string; to: string; lineId: string };
/** The ordered stops of one direction of a line, so a staff member's trial changes can replace them in this browser. */
export type PlannerDirection = { lineId: string; directionId: string; stops: { stopId: string; name: string }[] };

type Load = { kind: "idle" } | { kind: "ready"; answer: JourneysAnswer } | { kind: "unavailable" };

const DAYS: { value: ServiceDayType; label: string; short: string; sub: string }[] = [
  { value: "WEEKDAY", label: "Weekdays", short: "Mon–Fri", sub: "Weekdays" },
  { value: "SATURDAY", label: "Saturday", short: "Sat", sub: "Saturday" },
  { value: "SUNDAY_OR_HOLIDAY", label: "Sunday & holidays", short: "Sun & hol.", sub: "& holidays" },
];

const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const duration = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`);
const isClock = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
/** A time moved by some minutes, kept within the service day (00:00 to 23:59). */
const shift = (time: string, minutes: number) =>
  hhmm(Math.min(23 * 60 + 59, Math.max(0, Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) + minutes)));
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
/** Minutes from one HH:mm to a later one, across midnight. */
const span = (from: string, to: string) => (minutesOf(to) - minutesOf(from) + 1440) % 1440;

/**
 * The journey planner of the timetables page: origin and destination on a route line, time and service day;
 * the trips that leave at or after that time (`/api/journeys`), each drawn as a bar of its legs in the lines'
 * colours and opening into its stops; earlier and later trips slide in from their side.
 */
export function JourneyPlanner({
  intro,
  lines,
  stops: savedStops,
  directions = [],
  quick: savedQuick,
  initialFrom,
  initialTo,
}: {
  intro: ReactNode;
  lines: PlannerLine[];
  stops: PlannerStop[];
  directions?: PlannerDirection[];
  quick: QuickTrip[];
  initialFrom: string | null;
  initialTo: string | null;
}) {
  const [now] = useState(() => lisbonNow());
  const today = serviceDayOf(now.date);
  // A staff member's trial changes (2026-12-03, @hramos08), kept in this browser only: their stops and times replace
  // the saved ones on this page, and a note says what changed.
  const trialNetwork = useTrialNetwork();
  const trialTimetables = useTrialTimetables();
  const trial = trialChanges(lines, directions, trialNetwork);
  const timesOnTrial = Object.keys(trialTimetables).length > 0;
  const stops = trial ? trial.stops : savedStops;
  const quick = trial ? trial.quick : savedQuick;
  const known = (stopId: string) => (stops.some((stop) => stop.stopId === stopId) ? stopId : "");
  // The stops chosen; one that is not on the network (or not yet, while the trial changes load) counts as none.
  const [chosenFrom, setFrom] = useState(initialFrom ?? "");
  const [chosenTo, setTo] = useState(initialTo ?? "");
  const from = known(chosenFrom);
  const to = known(chosenTo);
  const [day, setDay] = useState<ServiceDayType>(today);
  const [after, setAfter] = useState(hhmm(now.minutes));
  const [load, setLoad] = useState<Load>({ kind: "idle" });
  const [open, setOpen] = useState<string | null>(null);
  const [swaps, setSwaps] = useState(0);
  // Where new results come from: later trips rise from below, earlier ones drop from above.
  const [paging, setPaging] = useState<"later" | "earlier" | "new">("new");
  const colour = (lineId: string) => lines.find((line) => line.lineId === lineId)?.colour ?? "var(--ink)";
  const nameOf = (stopId: string) => stops.find((stop) => stop.stopId === stopId)?.name ?? "";
  const ready = Boolean(from && to && from !== to && /^\d{2}:\d{2}$/.test(after));

  // Arriving from another page (the map's stop card), start at the top of the planner, not at the scroll
  // position the previous page had.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  // Quick trips. With one stop chosen: to (or from) the ends of every line that serves it; with none: each
  // line end to end.
  const ends = (lineId: string) => [...new Set(quick.filter((trip) => trip.lineId === lineId).flatMap((trip) => [trip.from, trip.to]))];
  const around = (stopId: string, leaving: boolean) => {
    const seen = new Set<string>([stopId]);
    return (stops.find((stop) => stop.stopId === stopId)?.lineIds ?? []).flatMap((lineId) =>
      ends(lineId)
        .filter((end) => !seen.has(end) && seen.add(end))
        .map((end) => (leaving ? { from: stopId, to: end, lineId } : { from: end, to: stopId, lineId })),
    );
  };
  const suggestions = from && !to ? around(from, true) : to && !from ? around(to, false) : quick;

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const controller = new AbortController();
    window.history.replaceState(null, "", `?${new URLSearchParams({ from, to })}`);
    const onTrial = Object.values(trialTimetables).filter((timetable) => timetable.serviceDayType === day);
    const request = onTrial.length
      ? fetch("/api/journeys", {
          method: "POST",
          cache: "no-store",
          signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ from, to, day, after, timetables: onTrial }),
        })
      : fetch(`/api/journeys?${new URLSearchParams({ from, to, day, after })}`, { cache: "no-store", signal: controller.signal });
    request
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as JourneysAnswer | null;
        if (alive) setLoad(response.ok && body && Array.isArray(body.journeys) ? { kind: "ready", answer: body } : { kind: "unavailable" });
      })
      .catch(() => alive && !controller.signal.aborted && setLoad({ kind: "unavailable" }));
    return () => {
      alive = false;
      controller.abort();
    };
  }, [ready, from, to, day, after, trialTimetables]);

  const current =
    load.kind === "ready" && load.answer.from === from && load.answer.to === to && load.answer.serviceDay === day && load.answer.after === after;
  const journeys = current && load.kind === "ready" ? load.answer.journeys : null;
  const live = day === today;
  const dayLabel = DAYS.find((item) => item.value === day)?.label ?? "";

  const change = (update: () => void, how: "later" | "earlier" | "new" = "new") => {
    setPaging(how);
    setOpen(null);
    update();
  };
  const later = () => journeys?.length && change(() => setAfter(hhmm(Math.min(23 * 60 + 59, journeys[journeys.length - 1].departs + 1))), "later");
  const earlier = () => journeys?.length && change(() => setAfter(hhmm(Math.max(0, journeys[0].departs - 60))), "earlier");

  const stopOptions = stops.map((stop) => (
    <option key={stop.stopId} value={stop.stopId}>
      {stop.stopId.startsWith(TRIAL_NEW) ? `${stop.name} (trial stop)` : stop.name}
    </option>
  ));

  return (
    <section className="planner" aria-label="Journey planner">
      {/* The title and the trip stay in place; only the results scroll. */}
      <div className="planner__side">
        {intro}
        {(trial || timesOnTrial) && (
          <div className="notice notice--info planner__trial" role="note" aria-label="Trial changes">
            <div>
              <p>
                These timetables show your trial changes, kept in this browser only; nothing was saved. Discard them in
                the staff network page.
              </p>
              {trial && trial.changes.length > 0 && (
                <ul>
                  {trial.changes.map((change) => (
                    <li key={change}>{change}</li>
                  ))}
                </ul>
              )}
              {timesOnTrial && <p>The trips use your trial times.</p>}
            </div>
          </div>
        )}
      <form className="trip glass glass--card" onSubmit={(event) => event.preventDefault()}>
        <div className={`trip__route${swaps ? " is-swapped" : ""}`}>
          <span className="trip__rail" aria-hidden="true">
            <span className="trip__dot trip__dot--from" />
            <span className="trip__dot trip__dot--to" />
          </span>
          <label className="trip__place">
            <span className="trip__label">From</span>
            <select key={`from-${swaps}`} className="trip__select trip__select--from" value={from} onChange={(event) => change(() => setFrom(event.target.value))}>
              <option value="">Choose a stop</option>
              {stopOptions}
            </select>
          </label>
          <label className="trip__place">
            <span className="trip__label">To</span>
            <select key={`to-${swaps}`} className="trip__select trip__select--to" value={to} onChange={(event) => change(() => setTo(event.target.value))}>
              <option value="">Choose a stop</option>
              {stopOptions}
            </select>
          </label>
          <button
            type="button"
            className="trip__swap"
            aria-label="Swap origin and destination"
            onClick={() =>
              change(() => {
                setFrom(to);
                setTo(from);
                setSwaps((n) => n + 1);
              })
            }
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 4v14M3.5 14.5 7 18l3.5-3.5M17 20V6M13.5 9.5 17 6l3.5 3.5" />
            </svg>
          </button>
        </div>

        <div className="trip__when">
          <span className="trip__label" id="leave-at-label">
            Leave at
          </span>
          <div className="trip__clock" role="group" aria-labelledby="leave-at-label">
            <button type="button" className="trip__step" aria-label="15 minutes earlier" onClick={() => change(() => setAfter(shift(after, -15)))}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 12h12" />
              </svg>
            </button>
            <input
              key={after}
              className="trip__time"
              aria-label="Leave at, 24-hour time"
              inputMode="numeric"
              autoComplete="off"
              maxLength={5}
              defaultValue={after}
              onInput={(event) => {
                const digits = event.currentTarget.value.replace(/\D/g, "").slice(0, 4);
                event.currentTarget.value = digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
              }}
              onBlur={(event) => {
                const value = event.currentTarget.value;
                if (isClock(value) && value !== after) change(() => setAfter(value));
                else event.currentTarget.value = after;
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
                if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                  event.preventDefault();
                  change(() => setAfter(shift(after, event.key === "ArrowUp" ? 5 : -5)));
                }
              }}
            />
            <button type="button" className="trip__step" aria-label="15 minutes later" onClick={() => change(() => setAfter(shift(after, 15)))}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 12h12M12 6v12" />
              </svg>
            </button>
          </div>
          <button
            type="button"
            className="trip__now"
            onClick={() =>
              change(() => {
                const moment = lisbonNow();
                setDay(serviceDayOf(moment.date));
                setAfter(hhmm(moment.minutes));
              })
            }
          >
            Now
          </button>
        </div>

        <div className="trip__days">
          <Segmented
            label="Service day"
            value={day}
            onChange={(value) => change(() => setDay(value as ServiceDayType))}
            options={DAYS.map((item) => ({
              value: item.value,
              label: item.short,
              ariaLabel: `${item.label}${item.value === today ? ", today" : ""}`,
              mark: item.value === today ? "Today" : undefined,
            }))}
          />
        </div>
        <p className="trip__note">Official Metro Mondego timetables · Sunday times on national holidays · changes allow 2 min</p>
      </form>
      </div>

      <div className="results" aria-live="polite">
        {!from || !to ? (
          <div className="quick">
            <h2>{from ? `From ${nameOf(from)}` : to ? `To ${nameOf(to)}` : "Where to?"}</h2>
            <p>
              {from
                ? "Where are you going? Choose a stop on the left, or one of the ends of its lines."
                : to
                  ? "Where do you start? Choose a stop on the left, or one of the ends of its lines."
                  : "Choose your stops on the left, or start from one of these trips."}
            </p>
            <ul key={`${from}|${to}`} className="quick__list">
              {suggestions.map((trip, n) => (
                  <li key={`${trip.from}-${trip.to}`} style={{ "--n": n, "--line": colour(trip.lineId) } as CSSProperties}>
                    <button
                      type="button"
                      onClick={() =>
                        change(() => {
                          setFrom(trip.from);
                          setTo(trip.to);
                        })
                      }
                    >
                      <span className="quick__tip" aria-hidden="true" />
                      <span className="quick__names">
                        <strong>{nameOf(trip.from)}</strong>
                        <span>to {nameOf(trip.to)}</span>
                      </span>
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        ) : from === to ? (
          <Empty title="Same stop" text="Choose two different stops." />
        ) : load.kind === "unavailable" ? (
          <Empty title="Timetables unavailable" text="Please try again in a moment." alert />
        ) : (
          <>
            <header className="results__head">
              <h2>
                {nameOf(from)} <span className="results__to">to</span> {nameOf(to)}
              </h2>
              <p>
                {dayLabel} · from {after}
              </p>
            </header>
            {current && load.kind === "ready" && load.answer.changesUnknown && <ServiceChangesUnknown />}
            {!journeys ? (
              <ol className="journeys" aria-busy="true" aria-label="Looking for trips">
                {[0, 1, 2].map((n) => (
                  <li key={n} className="journey journey--skeleton" style={{ "--n": n } as CSSProperties} />
                ))}
              </ol>
            ) : journeys.length === 0 ? (
              <Empty title="No more trips" text={`Nothing leaves after ${after} on ${dayLabel.toLowerCase()}.`}>
                <button type="button" className="btn btn--outline" onClick={() => change(() => setAfter("00:00"), "earlier")}>
                  From the first trip of the day
                </button>
              </Empty>
            ) : (
              <>
                <ol key={`${from}|${to}|${day}|${after}`} className={`journeys journeys--${paging}`}>
                  {journeys.map((journey, n) => {
                    const id = `${journey.departs}-${journey.arrives}`;
                    return (
                      <JourneyCard
                        key={`${id}-${journey.changes}`}
                        journey={journey}
                        n={n}
                        colour={colour}
                        wait={live ? journey.departs - now.minutes : null}
                        open={open === id}
                        onToggle={() => setOpen(open === id ? null : id)}
                      />
                    );
                  })}
                </ol>
                <div className="results__paging">
                  <button type="button" className="btn btn--outline" onClick={earlier}>
                    Earlier
                  </button>
                  <button type="button" className="btn btn--outline" onClick={later}>
                    Later
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/**
 * The planner's stops and quick trips with a staff member's trial changes in place of the saved directions, and one
 * line per changed line saying which stops were added and removed. Null without trial changes.
 */
function trialChanges(lines: PlannerLine[], directions: PlannerDirection[], network: TrialNetwork) {
  const keyOf = (direction: PlannerDirection) => `${direction.lineId}|${direction.directionId}`;
  if (!directions.some((direction) => network[keyOf(direction)])) return null;
  const byId = new Map<string, PlannerStop>();
  const stopsOf = (direction: PlannerDirection) => network[keyOf(direction)] ?? direction.stops;
  directions.forEach((direction) =>
    stopsOf(direction).forEach((stop) => {
      const entry = byId.get(stop.stopId) ?? { stopId: stop.stopId, name: stop.name, lineIds: [] };
      if (!entry.lineIds.includes(direction.lineId)) entry.lineIds.push(direction.lineId);
      byId.set(stop.stopId, entry);
    }),
  );
  const stops = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, "pt"));
  stops.forEach((stop) => stop.lineIds.sort());
  const quick = directions.flatMap((direction) => {
    const list = stopsOf(direction);
    return list.length > 1 ? [{ from: list[0].stopId, to: list[list.length - 1].stopId, lineId: direction.lineId }] : [];
  });
  const changes = lines.flatMap((line) => {
    const own = directions.filter((direction) => direction.lineId === line.lineId);
    if (!own.some((direction) => network[keyOf(direction)])) return [];
    const names = (lists: { stopId: string; name: string }[][]) => new Map(lists.flat().map((stop) => [stop.stopId, stop.name]));
    const saved = names(own.map((direction) => direction.stops));
    const now = names(own.map(stopsOf));
    const added = [...now].filter(([id]) => !saved.has(id)).map(([, name]) => name);
    const removed = [...saved].filter(([id]) => !now.has(id)).map(([, name]) => name);
    const parts = [added.length ? `added ${added.join(", ")}` : "", removed.length ? `removed ${removed.join(", ")}` : ""].filter(Boolean);
    return parts.length ? [`${line.designation}: ${parts.join("; ")}.`] : [];
  });
  return { stops, quick, changes };
}

function Empty({ title, text, alert, children }: { title: string; text: string; alert?: boolean; children?: ReactNode }) {
  return (
    <div className="results__empty" role={alert ? "alert" : undefined}>
      <h2>{title}</h2>
      <p>{text}</p>
      {children}
    </div>
  );
}

function JourneyCard({
  journey,
  n,
  colour,
  wait,
  open,
  onToggle,
}: {
  journey: Journey;
  n: number;
  colour: (lineId: string) => string;
  wait: number | null;
  open: boolean;
  onToggle: () => void;
}) {
  const changeAt = journey.legs.length > 1 ? journey.legs[0].stops[journey.legs[0].stops.length - 1].name : null;
  // The bar: each leg and each wait at its share of the journey's time.
  const parts = journey.legs.flatMap((leg, i) => {
    const ride = { kind: "ride" as const, leg, minutes: Math.max(1, span(leg.stops[0].time, leg.stops[leg.stops.length - 1].time)) };
    const next = journey.legs[i + 1];
    return next
      ? [ride, { kind: "wait" as const, leg, minutes: Math.max(1, span(leg.stops[leg.stops.length - 1].time, next.stops[0].time)) }]
      : [ride];
  });
  const [first, last] = [journey.legs[0], journey.legs[journey.legs.length - 1]];
  const [start, end] = [first.stops[0], last.stops[last.stops.length - 1]];
  const cancelled = journey.legs.find((leg) => leg.marks?.cancelled);
  const ends = journey.legs.flatMap((leg) => [leg.stops[0], leg.stops[leg.stops.length - 1]].map((stop) => ({ leg, stop })));
  const missed = ends.find(({ leg, stop }) => leg.marks?.notServedStopIds.includes(stop.stopId));
  // A wait is to the expected time; there is none for a bus that does not come.
  const boards = !first.marks?.cancelled && !first.marks?.notServedStopIds.includes(start.stopId);
  const left = wait === null || !boards ? null : wait + (delayAt(first.marks, start.stopId) ?? 0);
  const soon = left !== null && left >= 0 && left <= 15;
  // Long legs show their first and last stops; the stops between open on demand.
  const [shown, setShown] = useState<Set<string>>(() => new Set());
  const SHORT = 5;

  return (
    <li className={`journey${open ? " is-open" : ""}`} style={{ "--n": n } as CSSProperties}>
      <button type="button" className="journey__summary" aria-expanded={open} onClick={onToggle}>
        <span className="journey__top">
          <span className="journey__time">
            <time>{journey.departure}</time>
            <ExpectedTime marks={first.marks} stopId={start.stopId} time={journey.departure} />
          </span>
          <span className="journey__bar" aria-hidden="true">
            {parts.map((part, i) => (
              <span
                key={i}
                className={`journey__part journey__part--${part.kind}`}
                style={{ flexGrow: part.minutes, "--line": colour(part.leg.lineId), "--k": i } as CSSProperties}
              />
            ))}
          </span>
          <span className="journey__time">
            <time>{journey.arrival}</time>
            <ExpectedTime marks={last.marks} stopId={end.stopId} time={journey.arrival} />
          </span>
        </span>
        <span className="journey__bottom">
          <span className="journey__how">
            {changeAt ? (
              <>
                Change at <strong>{changeAt}</strong>
              </>
            ) : (
              "Direct"
            )}
            <span className="journey__dot" aria-hidden="true">
              ·
            </span>
            {duration(journey.minutes)}{" "}
            <Cancelled marks={cancelled?.marks} /> {missed && <NotServed marks={missed.leg.marks} stopId={missed.stop.stopId} />}
            {journey.legs[0].level && (
              <>
                <span className="journey__dot" aria-hidden="true">
                  ·
                </span>
                <OccupancyTag level={journey.legs[0].level} />
              </>
            )}
          </span>
          {left !== null && left >= 0 && <span className={`journey__wait${soon ? " is-soon" : ""}`}>{waitText(left)}</span>}
        </span>
      </button>
      <div className="journey__detail" aria-hidden={!open}>
        <div className="journey__detail-inner">
          {journey.legs.map((leg, i) => {
            const next = journey.legs[i + 1];
            return (
              <div key={leg.tripId} className="journey__leg" style={{ "--line": colour(leg.lineId) } as CSSProperties}>
                <p className="journey__line">
                  <span className="journey__line-tip" aria-hidden="true" />
                  {leg.designation}
                  <span className="journey__towards">to {leg.destination}</span>
                  <OccupancyTag level={leg.level} /> <Cancelled marks={leg.marks} />
                </p>
                <Notices notices={leg.marks?.notices} />
                <ol>
                  {leg.stops.map((stop, k, all) => {
                    const isEnd = k === 0 || k === leg.stops.length - 1;
                    // The cascade follows the rows shown: with the middle folded, the last stop is the third row.
                    // A leg with a stop not served is shown whole, so that its mark is not hidden.
                    const marked = all.some((item) => leg.marks?.notServedStopIds.includes(item.stopId));
                    const collapsed = leg.stops.length > SHORT && !marked && !shown.has(leg.tripId);
                    const row = collapsed ? (k === 0 ? 0 : k === all.length - 1 ? 2 : 1) : k;
                    const folded = collapsed && !isEnd;
                    if (folded && k > 1) return null;
                    if (folded) {
                      return (
                        <li key="between" className="journey__between">
                          <button type="button" onClick={() => setShown((set) => new Set(set).add(leg.tripId))}>
                            {leg.stops.length - 2} stops in between
                          </button>
                        </li>
                      );
                    }
                    return (
                      <li key={`${stop.stopId}-${k}`} className={isEnd ? "is-end" : undefined} style={{ "--k": row } as CSSProperties}>
                        <time>{stop.time}</time>
                        <span>
                          {stop.name} {stop.stopId.startsWith(TRIAL_NEW) && <span className="journey__trial">trial stop</span>}{" "}
                          <ExpectedTime marks={leg.marks} stopId={stop.stopId} time={stop.time} />{" "}
                          <NotServed marks={leg.marks} stopId={stop.stopId} />
                        </span>
                      </li>
                    );
                  })}
                </ol>
                {next && (
                  <p className="journey__change">
                    Change here · {span(leg.stops[leg.stops.length - 1].time, next.stops[0].time)} min
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </li>
  );
}
