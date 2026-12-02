"use client";

import { useActionState, useEffect, useState } from "react";
import { shiftTrip, type GridTrip } from "../../../lib/staff-maintenance";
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
 * Staff timetable editor (feature 003, US3; Q-06). Choose a line, direction and service day: the timetable in
 * effect today opens as a grid, one row per trip and one column per stop. Edit the times, add or remove trips,
 * and save it as a new version from a later service day.
 */
export function TimetableForm({ lines, firstAllowedDate }: Props) {
  const [state, formAction, pending] = useActionState(saveTimetable, { kind: "idle" } as TimetableSaveState);
  const [lineId, setLineId] = useState(lines[0].lineId);
  const line = lines.find((item) => item.lineId === lineId) ?? lines[0];
  const [directionId, setDirectionId] = useState(line.directions[0].directionId);
  const direction = line.directions.find((item) => item.directionId === directionId) ?? line.directions[0];
  const [serviceDayType, setServiceDayType] = useState(DAYS[0].value);
  const selection = `${line.lineId}|${direction.directionId}|${serviceDayType}`;

  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [edited, setEdited] = useState<{ selection: string; trips: GridTrip[] } | null>(null);
  const [gap, setGap] = useState("30");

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

  const ready = loaded?.selection === selection ? loaded : null;
  const trips: GridTrip[] =
    edited?.selection === selection ? edited.trips : ready && "trips" in ready ? ready.trips : [];
  const setTrips = (next: GridTrip[]) => setEdited({ selection, trips: next });
  const stops = direction.stops;

  const setTime = (row: number, column: number, value: string) =>
    setTrips(trips.map((trip, index) => (index === row ? { ...trip, times: trip.times.map((time, at) => (at === column ? value : time)) } : trip)));
  const addTrip = () => {
    const last = trips[trips.length - 1];
    const shift = Number(gap) || 0;
    setTrips([...trips, last ? shiftTrip(last, shift) : { times: stops.map(() => "") }]);
  };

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
          <input id="effectiveFrom" name="effectiveFrom" type="date" className="maintenance__select" min={firstAllowedDate} defaultValue={firstAllowedDate} required />
        </div>
      </div>
      <p className="field__hint">
        The grid starts with the timetable in effect today. Changes apply from the chosen day; today&apos;s trips keep
        their times. Leave a cell empty where a trip does not stop. Times after midnight are recognised.
      </p>

      {!ready && <p role="status">Loading the timetable…</p>}
      {ready && "error" in ready && (
        <p role="alert" className="notice notice--error">
          {ready.error}
        </p>
      )}
      {ready && "trips" in ready && (
        <div className="maintenance__grid">
          <table aria-label="Trips">
            <thead>
              <tr>
                <th scope="col">Trip</th>
                {stops.map((stop) => (
                  <th key={stop.stopId} scope="col">
                    {stop.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {trips.map((trip, row) => (
                <tr key={row}>
                  <th scope="row">
                    <span>{row + 1}</span>
                    <button type="button" className="btn btn--ghost" onClick={() => setTrips(trips.filter((_, other) => other !== row))} aria-label={`Remove trip ${row + 1}`}>
                      ✕
                    </button>
                  </th>
                  {stops.map((stop, column) => (
                    <td key={stop.stopId}>
                      <input
                        type="time"
                        aria-label={`Trip ${row + 1}, ${stop.name}`}
                        value={trip.times[column] ?? ""}
                        onChange={(event) => setTime(row, column, event.target.value)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {trips.length === 0 && <p className="field__hint">No trips yet. Add the first one below.</p>}
        </div>
      )}

      <div className="maintenance__row maintenance__toolbar">
        <div className="field">
          <label htmlFor="interval">New trip: minutes after the last one</label>
          <input id="interval" type="number" min={0} max={720} className="maintenance__select" value={gap} onChange={(event) => setGap(event.target.value)} />
        </div>
        <button type="button" className="btn btn--outline" onClick={addTrip} disabled={!ready || "error" in ready}>
          Add trip
        </button>
        <button type="button" className="btn btn--ghost" onClick={() => setTrips([])} disabled={trips.length === 0}>
          Remove all trips
        </button>
      </div>

      <input type="hidden" name="trips" value={JSON.stringify(trips)} />
      <button type="submit" className="btn btn--primary" disabled={pending || !ready || "error" in ready} aria-busy={pending}>
        {pending && <span className="btn__spinner" aria-hidden="true" />}
        Save timetable ({trips.length} trips)
      </button>
    </form>
  );
}
