"use client";

import gsap from "gsap";
import { useActionState, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { checkGrid, copyTrips, nextTrip, nextDay, retimeFollowing, shiftTrip, shiftTrips, tripAt, type GridTrip } from "../../../lib/staff-maintenance";
import { MaintenanceSwitch } from "../MaintenanceSwitch";
import { ChoiceList } from "../../ui/ChoiceList";
import DatePicker from "../../ui/DatePicker";
import { CloseIcon, CopyIcon, MinusIcon, PlusIcon } from "../../ui/icons";
import { Segmented } from "../../ui/Segmented";
import type { MaintainedLine } from "../maintenance-data";
import { SavedCard } from "../../ui/SavedCard";
import { TimetableChanges, timetableChanges } from "./TimetableChanges";
import { loadCurrentTrips, saveTimetable, type TimetableSaveState } from "./actions";

type Props = { lines: MaintainedLine[]; firstAllowedDate: string };

const DAYS = [
  { value: "WEEKDAY", label: "Mon–Fri", ariaLabel: "Weekdays" },
  { value: "SATURDAY", label: "Sat", ariaLabel: "Saturdays" },
  { value: "SUNDAY_OR_HOLIDAY", label: "Sun & hol.", ariaLabel: "Sundays and holidays" },
];
const COLOURS = ["var(--line-red)", "var(--line-blue)", "var(--line-green)"];
/** How far a trip header is dragged for each minute it moves. */
const PIXELS_PER_MINUTE = 6;

/** The day before a YYYY-MM-DD date (dates at UTC midnight). */
function dayBefore(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

/** A YYYY-MM-DD day as "Sat, 5 Dec 2026". */
function longDay(date: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
}

function moves(): boolean {
  return typeof window.matchMedia === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

type Loaded = { selection: string; trips: GridTrip[] } | { selection: string; error: string };

/**
 * Staff timetable editor (feature 003, US3; D-1, D-2; Q-06). Choose a line, direction and service day: the
 * timetable in effect opens as a grid with one column per trip and one row per stop. Copy a trip with a shift,
 * shift or remove a trip, and fix the cells flagged in red. Saving shows a before/after preview first; the new
 * version applies from a later service day (tomorrow by default) and needs no source document.
 */
export function TimetableForm({ lines, firstAllowedDate }: Props) {
  const [state, formAction, pending] = useActionState(saveTimetable, { kind: "idle" } as TimetableSaveState);
  const [lineId, setLineId] = useState(lines[0].lineId);
  const line = lines.find((item) => item.lineId === lineId) ?? lines[0];
  const [directionId, setDirectionId] = useState(line.directions[0].directionId);
  const direction = line.directions.find((item) => item.directionId === directionId) ?? line.directions[0];
  const [serviceDayType, setServiceDayType] = useState(DAYS[0].value);
  const [effectiveFrom, setEffectiveFrom] = useState(firstAllowedDate);
  const selection = `${line.lineId}|${direction.directionId}|${serviceDayType}`;

  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [edited, setEdited] = useState<{ selection: string; trips: GridTrip[] } | null>(null);
  // Bumped by each save, so the grid settles in again with the saved version.
  const [saves, setSaves] = useState(0);
  const [shift, setShift] = useState("30");
  const [previewing, setPreviewing] = useState(false);

  useEffect(() => {
    let current = true;
    loadCurrentTrips(line.lineId, direction.directionId, serviceDayType)
      .then((answer) => {
        if (!current) return;
        setLoaded(answer.kind === "ok" ? { selection, trips: answer.trips } : { selection, error: answer.message });
      })
      .catch(() => current && setLoaded({ selection, error: "The timetable could not be loaded. Try again in a moment." }));
    return () => {
      current = false;
    };
  }, [line.lineId, direction.directionId, serviceDayType, selection]);

  const stops = direction.stops;
  const ready = loaded?.selection === selection ? loaded : null;
  // After a save (2026-12-04, @rodrigomanao) the grid shows the version just saved, and the next preview compares
  // with it. `core` does not return the new trips' ids, so the trips added in that save get ids of this page only;
  // they are never sent as such, since saving reads the times alone (`tripsFromGrid`).
  const [savedVersion, setSavedVersion] = useState<{ selection: string; trips: GridTrip[]; effectiveFrom: string } | null>(null);
  const [done, setDone] = useState<{ trips: number; effectiveFrom: string } | null>(null);
  const submitted = useRef<{ selection: string; trips: GridTrip[] } | null>(null);
  const loadedTrips: GridTrip[] = ready && "trips" in ready ? ready.trips : [];
  const original: GridTrip[] = savedVersion?.selection === selection ? savedVersion.trips : loadedTrips;
  const trips: GridTrip[] = edited?.selection === selection ? edited.trips : original;
  const setTrips = (next: GridTrip[]) => {
    setEdited({ selection, trips: next });
    setPreviewing(false);
  };
  const checked = checkGrid(trips, stops);
  const minutes = Number.parseInt(shift, 10) || 0;

  const setTime = (row: number, column: number, value: string) =>
    setTrips(trips.map((trip, index) => (index === row ? { ...trip, times: trip.times.map((time, at) => (at === column ? value : time)) } : trip)));
  // The time a cell had when staff started typing in it: leaving the cell moves the later stops of that trip by the
  // same minutes (2026-12-03, @hramos08).
  const [typing, setTyping] = useState<{ row: number; column: number; value: string } | null>(null);
  const finishTyping = (row: number, column: number) => {
    if (typing?.row === row && typing.column === column && trips[row]) {
      const retimed = retimeFollowing(trips[row], column, typing.value);
      if (retimed !== trips[row]) setTrips(trips.map((trip, index) => (index === row ? retimed : trip)));
    }
    setTyping(null);
  };
  // A copy, like a shift, also moves the trips it would reach or pass (2026-12-03).
  const copy = (row: number) => setTrips(copyTrips(trips, row, minutes));
  // Shifting a trip also shifts, by the same minutes, the trips it would reach or pass (2026-12-03).
  const move = (row: number, by: number) => setTrips(shiftTrips(trips, row, by));
  const remove = (row: number) => setTrips(trips.filter((_, index) => index !== row));
  // A new trip: when it leaves is suggested from the last two trips, and staff may choose any other time.
  const suggested = nextTrip(trips, minutes, stops.length).times.find((time) => time.trim()) ?? "";
  const [leaves, setLeaves] = useState<string | null>(null);
  const leavesAt = leaves ?? suggested;
  const placed = tripAt(trips, leavesAt, stops.length);
  const addTrip = () => {
    if (!placed) return;
    setTrips([...trips.slice(0, placed.index), placed.trip, ...trips.slice(placed.index)]);
    setLeaves(null);
  };
  const comparison = previewing ? timetableChanges(original, trips, stops) : null;
  const usable = ready !== null && "trips" in ready;

  const lineIndex = lines.findIndex((item) => item.lineId === line.lineId);
  const colour = COLOURS[lineIndex] ?? "var(--ink)";
  const problems = checked.trips.flat().filter((cell) => cell.error).length;
  const departures = trips.map((trip) => trip.times.find((time) => time.trim()) ?? "").filter(Boolean);
  const changed = JSON.stringify(trips) !== JSON.stringify(original);

  // Motion (GSAP): a new timetable settles in; an added or copied trip lights its column; the preview opens.
  const grid = useRef<HTMLDivElement>(null);
  const previewBox = useRef<HTMLElement>(null);
  const tripCount = useRef<number | null>(null);
  const shownSelection = useRef<string | null>(null);
  useLayoutEffect(() => {
    const element = grid.current;
    const before = tripCount.current;
    const shown = `${selection}|${saves}`;
    const fresh = shownSelection.current !== shown;
    const afterSave = fresh && shownSelection.current?.startsWith(`${selection}|`) === true;
    tripCount.current = trips.length;
    shownSelection.current = shown;
    if (!element || !usable || !moves()) return;
    if (fresh) {
      const tween = gsap.fromTo(
        element.querySelectorAll("tbody tr"),
        { opacity: 0, y: 6 },
        {
          opacity: 1,
          y: 0,
          duration: 0.35,
          // After a save the grid settles in once the tick is drawn.
          delay: afterSave ? 0.6 : 0,
          ease: "power3.out",
          stagger: { amount: 0.25 },
          clearProps: "opacity,transform",
        },
      );
      return () => {
        tween.kill();
      };
    }
    if (before !== null && trips.length > before) {
      const added = element.querySelectorAll<HTMLElement>(".maint-grid__cell.is-new, .maint-grid__trip.is-new");
      const tween = gsap.fromTo(
        added,
        { backgroundColor: "rgba(242, 165, 45, 0.28)" },
        { backgroundColor: "rgba(242, 165, 45, 0)", duration: 1.4, delay: 0.2, ease: "power2.out", clearProps: "backgroundColor" },
      );
      return () => {
        tween.kill();
      };
    }
  }, [trips.length, selection, usable, saves]);
  useLayoutEffect(() => {
    if (!previewing || !previewBox.current || !moves()) return;
    const tween = gsap.fromTo(
      previewBox.current,
      { opacity: 0, y: 12 },
      { opacity: 1, y: 0, duration: 0.45, ease: "power3.out", clearProps: "opacity,transform" },
    );
    previewBox.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    return () => {
      tween.kill();
    };
  }, [previewing]);
  // The trip added last, to light its column once.
  const [newest, setNewest] = useState<number | null>(null);

  // Moving a trip (2026-12-04, @rodrigomanao): drag its header sideways, a minute for every few pixels; the column
  // follows the pointer and a chip shows where it will leave. Releasing shifts the trip, and the trips it reaches,
  // as the shift did before. The arrow keys move it a minute (five with Shift).
  const [dragging, setDragging] = useState<{ row: number; by: number } | null>(null);
  const dragStart = useRef<{ row: number; x: number } | null>(null);
  const columnOf = (row: number) => grid.current?.querySelectorAll<HTMLElement>(`[data-trip-col="${row}"]`) ?? [];
  const startDrag = (row: number, event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragStart.current = { row, x: event.clientX };
    setDragging({ row, by: 0 });
  };
  const followDrag = (event: PointerEvent<HTMLElement>) => {
    const start = dragStart.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    gsap.set(columnOf(start.row), { x: dx });
    const by = Math.round(dx / PIXELS_PER_MINUTE);
    if (by !== dragging?.by) setDragging({ row: start.row, by });
  };
  const endDrag = () => {
    const start = dragStart.current;
    if (!start) return;
    dragStart.current = null;
    const cells = columnOf(start.row);
    const by = dragging?.by ?? 0;
    setDragging(null);
    if (moves()) gsap.to(cells, { x: 0, duration: 0.25, ease: "power3.out", clearProps: "transform" });
    else gsap.set(cells, { clearProps: "transform" });
    if (by !== 0) {
      move(start.row, by);
      setNewest(start.row);
      setFlash((value) => value + 1);
    }
  };
  // Lights the moved column again even when it is the same column as last time.
  const [flash, setFlash] = useState(0);
  useLayoutEffect(() => {
    if (flash === 0 || newest === null || !moves()) return;
    const tween = gsap.fromTo(
      columnOf(newest),
      { backgroundColor: "rgba(242, 165, 45, 0.28)" },
      { backgroundColor: "rgba(242, 165, 45, 0)", duration: 1.2, ease: "power2.out", clearProps: "backgroundColor" },
    );
    return () => {
      tween.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flash]);
  // A save that went through: the saved version becomes the grid, the preview closes and the saved card shows.
  useEffect(() => {
    if (state.kind !== "saved" || !submitted.current) return;
    const sent = submitted.current;
    submitted.current = null;
    const trips = sent.trips.map((trip, index) => (trip.tripId ? trip : { ...trip, tripId: `${state.timetableVersionId}-${index}` }));
    setSavedVersion({ selection: sent.selection, trips, effectiveFrom: state.effectiveFrom });
    setEdited(null);
    setPreviewing(false);
    setNewest(null);
    setDone({ trips: state.trips, effectiveFrom: state.effectiveFrom });
    setSaves((count) => count + 1);
  }, [state]);

  const discard = () => {
    setEdited(null);
    setPreviewing(false);
    setNewest(null);
  };

  return (
    <form
      className="maint form"
      action={formAction}
      onSubmit={() => {
        submitted.current = { selection, trips };
      }}
    >
      <aside className="glass glass--card maint__controls enter" style={{ ["--i" as string]: 2 }} aria-label="Choose the timetable">
        <MaintenanceSwitch current="timetables" />
        <ChoiceList
          label="Line"
          name="lineId"
          options={lines.map((item, index) => ({ value: item.lineId, label: item.designation, colour: COLOURS[index] }))}
          value={line.lineId}
          onChange={setLineId}
        />
        <ChoiceList
          label="Direction"
          name="directionId"
          options={line.directions.map((item) => ({ value: item.directionId, label: item.label, colour }))}
          value={direction.directionId}
          onChange={setDirectionId}
        />
        <div className="choice-field">
          <span className="disruption-form__label" aria-hidden="true">
            Service day
          </span>
          <Segmented label="Service day" options={DAYS} value={serviceDayType} onChange={setServiceDayType} />
          <input type="hidden" name="serviceDayType" value={serviceDayType} />
        </div>
        <div className="choice-field">
          <DatePicker
            label="Applies from"
            value={effectiveFrom}
            today={dayBefore(firstAllowedDate)}
            min={firstAllowedDate}
            shortcuts={[
              { label: "Tomorrow", days: 1 },
              { label: "In a week", days: 7 },
            ]}
            describedBy="effectiveFromHint"
            onChange={(day) => {
              setEffectiveFrom(day);
              setPreviewing(false);
            }}
          />
          <input type="hidden" name="effectiveFrom" value={effectiveFrom} />
          <span id="effectiveFromHint" className="field__hint">
            From tomorrow at the earliest; earlier days keep the timetable in effect.
          </span>
        </div>
        <details className="maint__help">
          <summary>How the grid works</summary>
          <p>
            Each column is a trip and each row a stop, in travel order. The grid starts with the timetable in effect
            today; your changes apply from the chosen day, and today&apos;s trips keep their times. Leave a cell empty
            where a trip does not stop. A trip that passes midnight is marked &quot;next day&quot;. Changing the time of a
            stop moves the later stops of that trip by the same minutes. The trips go in the order they leave their
            first stop.
          </p>
          <p>
            &quot;Add trip&quot; puts the new trip in its place by time, with the running times of the last trip before it
            that runs the whole line. &quot;Add empty trip&quot; adds a column at the end to fill by hand. Copy and shift
            move by the minutes you set; a copy or a moved trip also moves, by the same minutes, the trips it would
            reach or pass.
          </p>
        </details>
      </aside>

      <div className="maint__main enter" style={{ ["--i" as string]: 3 }}>
        <header className="maint__head" style={{ ["--line" as string]: colour }}>
          <h2 className="maint__title">
            <span className="board-line__mark" aria-hidden="true" />
            {line.designation}
            <span className="maint__towards">
              {direction.label} · {DAYS.find((day) => day.value === serviceDayType)?.ariaLabel}
            </span>
          </h2>
          {usable && (
            <ul className="maint__facts" aria-label="Timetable summary">
              <li>
                <strong>{trips.length}</strong> {trips.length === 1 ? "trip" : "trips"}
              </li>
              {departures.length > 0 && (
                <li>
                  {departures[0]} – {departures[departures.length - 1]}
                </li>
              )}
              <li className={problems > 0 ? "is-problem" : "is-ok"}>
                {problems > 0 ? `${problems} ${problems === 1 ? "cell to fix" : "cells to fix"}` : "No problems"}
              </li>
              {changed && <li className="is-changed">Edited</li>}
              {!changed && savedVersion?.selection === selection && <li className="is-ok">Saved · from {longDay(savedVersion.effectiveFrom)}</li>}
            </ul>
          )}
        </header>

        {!ready && (
          <p role="status" className="glass glass--card maint__status">
            Loading the timetable…
          </p>
        )}
        {ready && "error" in ready && (
          <p role="alert" className="notice notice--error">
            {ready.error}
          </p>
        )}

        {usable && (
          <>
            <section className="glass glass--card maint__tools" aria-label="Trips">
              <div className="maint__tool">
                <label htmlFor="leavesAt" className="disruption-form__label">
                  New trip leaves at
                </label>
                <div className="maint__add">
                  <input
                    id="leavesAt"
                    type="text"
                    inputMode="numeric"
                    placeholder="HH:MM"
                    maxLength={5}
                    className="maint__time"
                    value={leavesAt}
                    aria-describedby="leavesAtHint"
                    onChange={(event) => setLeaves(event.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn--outline"
                    onClick={() => {
                      if (placed) setNewest(placed.index);
                      addTrip();
                    }}
                    disabled={!placed}
                  >
                    <PlusIcon />
                    Add trip
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => {
                      setNewest(trips.length);
                      setTrips([...trips, { times: stops.map(() => "") }]);
                    }}
                  >
                    Add empty trip
                  </button>
                </div>
                <span id="leavesAtHint" className="field__hint">
                  Suggested from the gap between the last two trips; it takes the running times of the trip before it.
                </span>
              </div>
              <div className="maint__tool">
                <label htmlFor="shiftMinutes" className="disruption-form__label">
                  Minutes for the copy
                </label>
                <div className="delay-stepper">
                  <button type="button" className="time-field__step" aria-label="5 minutes less" onClick={() => setShift(String(minutes - 5))}>
                    <MinusIcon />
                  </button>
                  <input
                    id="shiftMinutes"
                    type="number"
                    min={-720}
                    max={720}
                    className="delay-stepper__input"
                    value={shift}
                    onChange={(event) => setShift(event.target.value)}
                  />
                  <span className="delay-stepper__unit" aria-hidden="true">
                    min
                  </span>
                  <button type="button" className="time-field__step" aria-label="5 minutes more" onClick={() => setShift(String(minutes + 5))}>
                    <PlusIcon />
                  </button>
                </div>
              </div>
              <p id="moveHint" className="field__hint maint__move-hint">
                To move a trip, drag its header sideways, or focus it and use the arrow keys (Shift for 5 minutes).
              </p>
            </section>

            <div ref={grid} className="glass glass--card maint-grid">
              <div className="maint-grid__scroll">
                <table aria-label="Timetable grid">
                  <thead>
                    <tr>
                      <th scope="col" className="maint-grid__corner">
                        Stop
                      </th>
                      {trips.map((trip, row) => (
                        <th
                          key={row}
                          scope="col"
                          data-trip-col={row}
                          className={`maint-grid__trip${row === newest ? " is-new" : ""}${dragging?.row === row ? " is-dragging" : ""}`}
                        >
                          <span
                            role="button"
                            tabIndex={0}
                            className="maint-grid__handle"
                            aria-label={`Move trip ${row + 1}`}
                            aria-describedby="moveHint"
                            title="Drag sideways to move the trip"
                            onPointerDown={(event) => startDrag(row, event)}
                            onPointerMove={followDrag}
                            onPointerUp={endDrag}
                            onPointerCancel={endDrag}
                            onKeyDown={(event) => {
                              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                              event.preventDefault();
                              const step = event.shiftKey ? 5 : 1;
                              move(row, event.key === "ArrowLeft" ? -step : step);
                            }}
                          >
                            <span className="maint-grid__grip" aria-hidden="true" />
                            <span className="maint-grid__trip-name">Trip {row + 1}</span>
                            <span className="maint-grid__trip-time">{trip.times.find((time) => time.trim()) ?? "—"}</span>
                            {dragging?.row === row && (
                              <span className="maint-grid__drag-chip" aria-hidden="true">
                                {dragging.by === 0
                                  ? "Drag sideways"
                                  : `${shiftTrip(trip, dragging.by).times.find((time) => time) ?? ""} · ${dragging.by > 0 ? "+" : "−"}${Math.abs(dragging.by)} min`}
                              </span>
                            )}
                          </span>
                          <span className="maint-grid__actions">
                            <button
                              type="button"
                              className="maint-grid__action"
                              onClick={() => {
                                setNewest(row + 1);
                                copy(row);
                              }}
                              aria-label={`Copy trip ${row + 1} with the shift`}
                              title="Copy, the minutes below later"
                            >
                              <CopyIcon />
                            </button>
                            <button
                              type="button"
                              className="maint-grid__action maint-grid__action--remove"
                              onClick={() => remove(row)}
                              aria-label={`Remove trip ${row + 1}`}
                              title="Remove"
                            >
                              <CloseIcon />
                            </button>
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {stops.map((stop, column) => (
                      <tr key={stop.stopId}>
                        <th scope="row" className="maint-grid__stop">
                          {stop.name}
                        </th>
                        {trips.map((trip, row) => {
                          const cell = checked.trips[row][column];
                          const note = cell.error ?? (cell.dayOffset ? "Next day" : null);
                          const noteId = `cell-${row}-${column}`;
                          return (
                            <td
                              key={row}
                              data-trip-col={row}
                              className={`maint-grid__cell${cell.error ? " is-error" : ""}${cell.dayOffset ? " is-next-day" : ""}${
                                row === newest ? " is-new" : ""
                              }${trip.times[column]?.trim() ? "" : " is-empty"}`}
                            >
                              <input
                                type="text"
                                inputMode="numeric"
                                placeholder="·"
                                maxLength={5}
                                aria-label={`Trip ${row + 1}, ${stop.name}`}
                                aria-invalid={cell.error ? true : undefined}
                                aria-describedby={note ? noteId : undefined}
                                value={trip.times[column] ?? ""}
                                onFocus={() => setTyping({ row, column, value: trip.times[column] ?? "" })}
                                onBlur={() => finishTyping(row, column)}
                                onChange={(event) => setTime(row, column, event.target.value)}
                              />
                              {note && (
                                <small id={noteId} className={cell.error ? "maint-grid__error" : "maint-grid__note"}>
                                  {note}
                                </small>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {trips.length === 0 && <p className="field__hint maint-grid__empty">No trips. Add one, or save to publish a day without service.</p>}
            </div>
          </>
        )}

        {comparison && (
          <section ref={previewBox} className="glass glass--card maint__preview" aria-label="Changes before saving">
            <h3>Before saving</h3>
            <p>
              A new version with {trips.length} trips that applies from {longDay(effectiveFrom)}; earlier days keep the timetable in
              effect.
            </p>
            <TimetableChanges changes={comparison} />
            {state.kind === "refused" && !pending && state.dateTaken === effectiveFrom ? (
              <div role="alert" className="notice notice--error maint__taken">
                <p>
                  A version of this timetable already starts on {longDay(effectiveFrom)}
                  {savedVersion?.selection === selection && savedVersion.effectiveFrom === effectiveFrom ? " (the one you just saved)" : ""}. Each day
                  can start one version only; choose a later day for this one.
                </p>
                <button type="button" className="btn btn--outline" onClick={() => setEffectiveFrom(nextDay(effectiveFrom))}>
                  Apply from {longDay(nextDay(effectiveFrom))}
                </button>
              </div>
            ) : (
              state.kind === "refused" &&
              !pending &&
              !state.dateTaken && (
                <p role="alert" className="notice notice--error">
                  {state.message}
                </p>
              )
            )}
            <div className="maint__actions-row">
              <button type="button" className="btn btn--ghost maint__discard" onClick={discard}>
                Discard changes
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setPreviewing(false)}>
                Back to editing
              </button>
              <button type="submit" className="btn btn--primary" disabled={pending} aria-busy={pending}>
                {pending && <span className="btn__spinner" aria-hidden="true" />}
                Confirm and save
              </button>
            </div>
          </section>
        )}

        {done && (
          <SavedCard title="Timetable saved" onDone={() => setDone(null)}>
            {done.trips} {done.trips === 1 ? "trip" : "trips"}, from {longDay(done.effectiveFrom)}. Passengers see it from that
            day; earlier days keep the timetable in effect.
          </SavedCard>
        )}
        <input type="hidden" name="trips" value={JSON.stringify(trips)} />
        {!comparison && (
          <div className="maint__bar">
            <span className="maint__bar-text">
              {!usable
                ? ""
                : problems > 0
                  ? "Fix the cells in red to preview."
                  : changed
                    ? "Preview what your changes do, then save."
                    : "No changes yet."}
            </span>
            {changed && (
              <button type="button" className="btn btn--ghost maint__discard" onClick={discard}>
                Discard changes
              </button>
            )}
            <button type="button" className="btn btn--primary" onClick={() => setPreviewing(true)} disabled={!usable || !checked.valid || !effectiveFrom}>
              Preview changes
            </button>
          </div>
        )}
      </div>
    </form>
  );
}
