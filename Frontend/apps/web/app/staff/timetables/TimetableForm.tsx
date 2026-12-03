"use client";

import { useActionState, useEffect, useState } from "react";
import { checkGrid, compareTimetables, copyTrip, gridFromTimetable, nextTrip, shiftTrip, type GridTrip } from "../../../lib/staff-maintenance";
import { useTrialNetwork, useTrialTimetables } from "../../../lib/trial-network";
import type { MaintainedLine } from "../maintenance-data";
import { loadCurrentTrips, saveTimetable, type TimetableSaveState } from "./actions";

type Props = { lines: MaintainedLine[]; firstAllowedDate: string };

const DAYS = [
  { value: "WEEKDAY", label: "Weekdays" },
  { value: "SATURDAY", label: "Saturdays" },
  { value: "SUNDAY_OR_HOLIDAY", label: "Sundays and holidays" },
];

type Loaded = { selection: string; trips: GridTrip[] } | { selection: string; error: string };

/**
 * Staff timetable editor (feature 003, US3; D-1, D-2; Q-06). Choose a line, direction and service day: the
 * timetable in effect opens as a grid with one column per trip and one row per stop. Copy a trip with a shift,
 * shift or remove a trip, and fix the cells flagged in red. Saving shows a before/after preview first; the new
 * version applies from a later service day (tomorrow by default) and needs no source document.
 *
 * When the staff member has trial stop changes for the direction (`lib/trial-network.ts`, 2026-12-03), the grid shows
 * the trial stops and the recalculated trial times instead; they are never saved, so saving is off until the trial
 * changes are discarded on the network page.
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

  const trialNetwork = useTrialNetwork();
  const trialTimetables = useTrialTimetables();
  const trialStops = trialNetwork[`${line.lineId}|${direction.directionId}`];
  const trialTimetable = trialTimetables[selection];
  const trying = Boolean(trialStops || trialTimetable);
  const stops = trialStops ?? direction.stops;
  const trialTrips: GridTrip[] = trialTimetable
    ? gridFromTimetable(trialTimetable, stops).map((row, index) => ({ tripId: trialTimetable.trips[index].tripId, ...row }))
    : [];

  const loadedHere = loaded?.selection === selection ? loaded : null;
  const ready: Loaded | null = trying ? { selection, trips: trialTrips } : loadedHere;
  const original: GridTrip[] = ready && "trips" in ready ? ready.trips : [];
  const trips: GridTrip[] = edited?.selection === selection ? edited.trips : original;
  const setTrips = (next: GridTrip[]) => {
    setEdited({ selection, trips: next });
    setPreviewing(false);
  };
  const checked = checkGrid(trips, stops);
  const minutes = Number.parseInt(shift, 10) || 0;

  const setTime = (row: number, column: number, value: string) =>
    setTrips(trips.map((trip, index) => (index === row ? { ...trip, times: trip.times.map((time, at) => (at === column ? value : time)) } : trip)));
  const copy = (row: number) => setTrips([...trips.slice(0, row + 1), copyTrip(trips[row], minutes), ...trips.slice(row + 1)]);
  const move = (row: number) => setTrips(trips.map((trip, index) => (index === row ? shiftTrip(trip, minutes) : trip)));
  const remove = (row: number) => setTrips(trips.filter((_, index) => index !== row));
  const comparison = previewing ? compareTimetables(original, trips, stops) : null;
  const usable = ready !== null && "trips" in ready;

  return (
    <form className="glass glass--card form maintenance" action={formAction}>
      {state.kind === "refused" && (
        <p role="alert" className="notice notice--error">
          {state.message}
        </p>
      )}
      {state.kind === "saved" && (
        <p role="status" className="notice notice--success">
          Timetable saved with {state.trips} trips. It applies from {state.effectiveFrom}; earlier days keep the
          previous timetable.
        </p>
      )}
      <div className="maintenance__row">
        <div className="field">
          <label htmlFor="lineId">Line</label>
          <select id="lineId" name="lineId" className="maintenance__select" value={line.lineId} onChange={(event) => setLineId(event.target.value)}>
            {lines.map((item) => (
              <option key={item.lineId} value={item.lineId}>
                {item.designation}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="directionId">Direction</label>
          <select id="directionId" name="directionId" className="maintenance__select" value={direction.directionId} onChange={(event) => setDirectionId(event.target.value)}>
            {line.directions.map((item) => (
              <option key={item.directionId} value={item.directionId}>
                {item.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="serviceDayType">Service day</label>
          <select id="serviceDayType" name="serviceDayType" className="maintenance__select" value={serviceDayType} onChange={(event) => setServiceDayType(event.target.value)}>
            {DAYS.map((day) => (
              <option key={day.value} value={day.value}>
                {day.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="effectiveFrom">Applies from</label>
          <input
            id="effectiveFrom"
            name="effectiveFrom"
            type="date"
            className="maintenance__select"
            min={firstAllowedDate}
            value={effectiveFrom}
            onChange={(event) => {
              setEffectiveFrom(event.target.value);
              setPreviewing(false);
            }}
            required
          />
        </div>
      </div>
      <p className="field__hint">
        Each column is a trip and each row a stop, in travel order. The grid starts with the timetable in effect today;
        your changes apply from the chosen day, and today&apos;s trips keep their times. Leave a cell empty where a trip
        does not stop. A trip that passes midnight is marked &quot;next day&quot;. &quot;Add trip&quot; repeats the last
        trip as far after it as the last two trips are apart (with one trip, by the minutes for copy and shift).
      </p>

      {trying && (
        <p className="notice notice--info">
          <strong>Trial timetable:</strong> these are your trial stops and the times recalculated from them. They are
          kept in this browser only and cannot be saved; discard the trial changes on the network page to save
          timetables again.
        </p>
      )}
      {!ready && <p role="status">Loading the timetable…</p>}
      {ready && "error" in ready && (
        <p role="alert" className="notice notice--error">
          {ready.error}
        </p>
      )}
      {usable && (
        <>
          <div className="maintenance__row maintenance__toolbar">
            <div className="field">
              <label htmlFor="shiftMinutes">Minutes for copy and shift</label>
              <input id="shiftMinutes" type="number" min={-720} max={720} className="maintenance__select" value={shift} onChange={(event) => setShift(event.target.value)} />
            </div>
            <button
              type="button"
              className="btn btn--outline"
              onClick={() => setTrips([...trips, nextTrip(trips, minutes, stops.length)])}
              title="The last trip again, as far after it as the last two trips are apart"
            >
              Add trip
            </button>
          </div>
          <div className="maintenance__grid">
            <table aria-label="Timetable grid">
              <thead>
                <tr>
                  <th scope="col">Stop</th>
                  {trips.map((_, row) => (
                    <th key={row} scope="col">
                      <span>Trip {row + 1}</span>
                      <span className="maintenance__actions">
                        <button type="button" className="btn btn--ghost" onClick={() => copy(row)} aria-label={`Copy trip ${row + 1} with the shift`} title="Copy with the shift">
                          ⧉
                        </button>
                        <button type="button" className="btn btn--ghost" onClick={() => move(row)} aria-label={`Shift trip ${row + 1}`} title="Shift by the minutes">
                          ⇥
                        </button>
                        <button type="button" className="btn btn--ghost" onClick={() => remove(row)} aria-label={`Remove trip ${row + 1}`} title="Remove">
                          ✕
                        </button>
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {stops.map((stop, column) => (
                  <tr key={stop.stopId}>
                    <th scope="row">{stop.name}</th>
                    {trips.map((trip, row) => {
                      const cell = checked.trips[row][column];
                      const note = cell.error ?? (cell.dayOffset ? "Next day" : null);
                      const noteId = `cell-${row}-${column}`;
                      return (
                        <td key={row} className={cell.error ? "maintenance__cell maintenance__cell--error" : "maintenance__cell"}>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="HH:MM"
                            maxLength={5}
                            aria-label={`Trip ${row + 1}, ${stop.name}`}
                            aria-invalid={cell.error ? true : undefined}
                            aria-describedby={note ? noteId : undefined}
                            value={trip.times[column] ?? ""}
                            onChange={(event) => setTime(row, column, event.target.value)}
                          />
                          {note && (
                            <small id={noteId} className={cell.error ? "maintenance__cell-error" : "maintenance__cell-note"}>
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
            {trips.length === 0 && <p className="field__hint">No trips. Add one, or save to publish a day without service.</p>}
          </div>
        </>
      )}

      {comparison && (
        <section className="notice notice--info maintenance__preview" aria-label="Changes before saving">
          <p>
            <strong>Before saving:</strong> this is a new version with {trips.length} trips that applies from {effectiveFrom}; earlier
            days keep the timetable in effect.
          </p>
          {comparison.added.length + comparison.removed.length + comparison.changed.length === 0 && <p>No changes against the timetable in effect.</p>}
          {(
            [
              ["Added", comparison.added],
              ["Removed", comparison.removed],
              ["Changed", comparison.changed],
            ] as const
          ).map(([title, items]) =>
            items.length ? (
              <div key={title}>
                <p>
                  {title} ({items.length})
                </p>
                <ul>
                  {items.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null,
          )}
          <div className="maintenance__row">
            <button type="button" className="btn btn--ghost" onClick={() => setPreviewing(false)}>
              Back to editing
            </button>
            <button type="submit" className="btn btn--primary" disabled={pending || trying} aria-busy={pending}>
              {pending && <span className="btn__spinner" aria-hidden="true" />}
              Confirm and save
            </button>
          </div>
        </section>
      )}

      <input type="hidden" name="trips" value={JSON.stringify(trips)} />
      {!comparison && (
        <button type="button" className="btn btn--primary" onClick={() => setPreviewing(true)} disabled={trying || !usable || !checked.valid || !effectiveFrom}>
          Preview changes
        </button>
      )}
    </form>
  );
}
