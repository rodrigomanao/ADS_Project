"use client";

import gsap from "gsap";
import { useLayoutEffect, useRef, useState } from "react";
import { normaliseTime, type GridTrip } from "../../../lib/staff-maintenance";

type Stop = { stopId: string; name: string };
type StopChange = { name: string; from: string; to: string };
type Change =
  | { kind: "added"; number: number; leaves: string }
  | { kind: "removed"; number: number; leaves: string }
  | { kind: "changed"; number: number; was: number; from: string; to: string; moved: number | null; stops: StopChange[] };

/** How many rows show before "Show all". */
const FIRST = 8;

function minutesOf(time: string): number | null {
  const clock = normaliseTime(time);
  if (!clock) return null;
  const [hours, minutes] = clock.split(":").map(Number);
  return hours * 60 + minutes;
}

function departure(trip: GridTrip): string {
  const time = trip.times.find((value) => value.trim());
  return time ? (normaliseTime(time) ?? time.trim()) : "no times";
}

/** The minutes between two clock times, the short way round midnight. */
function gap(from: string, to: string): number | null {
  const a = minutesOf(from);
  const b = minutesOf(to);
  if (a === null || b === null) return null;
  let difference = b - a;
  if (difference > 720) difference -= 1440;
  if (difference < -720) difference += 1440;
  return difference;
}

/**
 * The changes against the timetable in effect, one row per trip (2026-12-04, @rodrigomanao): the trip number, when it
 * left and leaves now, and by how much it moved when every stop moved the same; the stop by stop times only behind
 * "Details". Trips are matched by their id, like `compareTimetables`.
 */
export function timetableChanges(before: GridTrip[], after: GridTrip[], stops: Stop[]): Change[] {
  const position = new Map(before.flatMap((trip, index) => (trip.tripId ? [[trip.tripId, index] as const] : [])));
  const kept = new Set(after.map((trip) => trip.tripId).filter(Boolean));
  const changes: Change[] = [];
  after.forEach((trip, index) => {
    const was = trip.tripId === undefined ? undefined : position.get(trip.tripId);
    if (was === undefined) {
      changes.push({ kind: "added", number: index + 1, leaves: departure(trip) });
      return;
    }
    const previous = before[was];
    const changed = stops.flatMap((stop, column) => {
      const from = normaliseTime(previous.times[column] ?? "") ?? "";
      const to = normaliseTime(trip.times[column] ?? "") ?? trip.times[column]?.trim() ?? "";
      return from === to ? [] : [{ name: stop.name, from, to }];
    });
    if (changed.length === 0) return;
    const served = stops.filter((_, column) => previous.times[column]?.trim() || trip.times[column]?.trim()).length;
    const gaps = changed.map((stop) => gap(stop.from, stop.to));
    const moved = changed.length === served && gaps.every((value) => value !== null && value === gaps[0]) ? gaps[0] : null;
    changes.push({ kind: "changed", number: index + 1, was: was + 1, from: departure(previous), to: departure(trip), moved, stops: changed });
  });
  before.forEach((trip, index) => {
    if (trip.tripId && !kept.has(trip.tripId)) changes.push({ kind: "removed", number: index + 1, leaves: departure(trip) });
  });
  return changes;
}

const TITLES = { added: "Added", changed: "Changed", removed: "Removed" } as const;

function Row({ change }: { change: Change }) {
  const [open, setOpen] = useState(false);
  const details = useRef<HTMLTableElement>(null);
  useLayoutEffect(() => {
    if (!open || !details.current) return;
    if (typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const tween = gsap.fromTo(details.current, { opacity: 0, y: -4 }, { opacity: 1, y: 0, duration: 0.25, ease: "power3.out", clearProps: "all" });
    return () => {
      tween.kill();
    };
  }, [open]);

  if (change.kind !== "changed") {
    return (
      <li className={`maint-change maint-change--${change.kind}`}>
        <span className="maint-change__kind">{TITLES[change.kind]}</span>
        <span className="maint-change__trip">Trip {change.number}</span>
        <span className="maint-change__times">{change.kind === "added" ? `leaves ${change.leaves}` : `left ${change.leaves}`}</span>
      </li>
    );
  }
  const detailsId = `change-${change.number}`;
  return (
    <li className="maint-change maint-change--changed">
      <span className="maint-change__kind">{TITLES.changed}</span>
      <span className="maint-change__trip">
        Trip {change.number}
        {change.was !== change.number && <span className="maint-change__was"> (was {change.was})</span>}
      </span>
      <span className="maint-change__times">
        {change.from === change.to ? `leaves ${change.to}` : `${change.from} → ${change.to}`}
      </span>
      <span className="maint-change__what">
        {change.moved !== null
          ? `${change.moved > 0 ? "+" : "−"}${Math.abs(change.moved)} min`
          : change.stops.length === 1
            ? "1 stop"
            : `${change.stops.length} stops`}
      </span>
      <button
        type="button"
        className="maint-change__toggle"
        aria-label={`Details of trip ${change.number}`}
        aria-expanded={open}
        aria-controls={detailsId}
        onClick={() => setOpen(!open)}
      >
        {open ? "Hide" : "Details"}
      </button>
      {open && (
        <table ref={details} id={detailsId} className="maint-change__details" aria-label={`Trip ${change.number}, stop by stop`}>
          <thead>
            <tr>
              <th scope="col">Stop</th>
              <th scope="col">Before</th>
              <th scope="col">After</th>
            </tr>
          </thead>
          <tbody>
            {change.stops.map((stop) => (
              <tr key={stop.name}>
                <th scope="row">{stop.name}</th>
                <td>{stop.from || "—"}</td>
                <td>{stop.to || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </li>
  );
}

/** The preview's list of changes: counts first, then one row per trip, the first few until "Show all". */
export function TimetableChanges({ changes }: { changes: Change[] }) {
  const [all, setAll] = useState(false);
  if (changes.length === 0) return <p className="field__hint">No changes against the timetable in effect.</p>;
  const counts = (["added", "changed", "removed"] as const).map((kind) => [kind, changes.filter((change) => change.kind === kind).length] as const);
  const shown = all ? changes : changes.slice(0, FIRST);
  return (
    <div className="maint-changes">
      <ul className="maint__facts" aria-label="Changes by kind">
        {counts
          .filter(([, count]) => count > 0)
          .map(([kind, count]) => (
            <li key={kind} className={`maint-changes__count maint-changes__count--${kind}`}>
              {TITLES[kind]} ({count})
            </li>
          ))}
      </ul>
      <ul className="maint-changes__list" aria-label="Changed trips">
        {shown.map((change) => (
          <Row key={`${change.kind}-${change.number}`} change={change} />
        ))}
      </ul>
      {changes.length > FIRST && (
        <button type="button" className="btn btn--ghost maint-changes__more" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${changes.length} changes`}
        </button>
      )}
    </div>
  );
}
