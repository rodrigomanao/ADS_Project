"use client";

import { useActionState, useEffect, useState } from "react";
import type { MaintainedLine } from "../maintenance-data";
import { saveStopSequence, type StopEntry, type StopSequenceState } from "./actions";

type Props = { lines: MaintainedLine[] };

/** A row of the editor: an existing stop, or a new stop to create when saving. */
type Row = { key: string; stopId?: string; name: string; savedName?: string };

const NEW = "__new__";

/**
 * Staff editor for a direction's ordered stops (feature 003, US3): pick a line and direction, then add stops
 * (existing or new), rename, move or remove them. Saving replaces the sequence in `core`.
 */
export function StopSequenceForm({ lines }: Props) {
  const [state, formAction, pending] = useActionState(saveStopSequence, { kind: "idle" } as StopSequenceState);
  const [lineId, setLineId] = useState(lines[0].lineId);
  const line = lines.find((item) => item.lineId === lineId) ?? lines[0];
  const [directionId, setDirectionId] = useState(line.directions[0].directionId);
  const direction = line.directions.find((item) => item.directionId === directionId) ?? line.directions[0];
  const selection = `${line.lineId}|${direction.directionId}`;
  const savedHere = state.kind === "saved" && state.lineId === line.lineId && state.directionId === direction.directionId;
  const saved = savedHere ? state.stops : direction.stops;
  const savedKey = `${selection}|${saved.map((stop) => stop.stopId).join(",")}`;

  const [edited, setEdited] = useState<{ base: string; rows: Row[] } | null>(null);
  const rows: Row[] =
    edited && edited.base === savedKey ? edited.rows : saved.map((stop) => ({ key: stop.stopId, stopId: stop.stopId, name: stop.name, savedName: stop.name }));
  const setRows = (next: Row[]) => setEdited({ base: savedKey, rows: next });

  const knownStops = new Map(lines.flatMap((item) => item.directions.flatMap((entry) => entry.stops)).map((stop) => [stop.stopId, stop.name]));
  if (savedHere) for (const stop of state.stops) knownStops.set(stop.stopId, stop.name);
  const [choice, setChoice] = useState(NEW);
  const [newName, setNewName] = useState("");
  const [position, setPosition] = useState("");

  const move = (index: number, by: number) => {
    const next = [...rows];
    const [row] = next.splice(index, 1);
    next.splice(index + by, 0, row);
    setRows(next);
  };
  const add = () => {
    const name = choice === NEW ? newName.trim() : (knownStops.get(choice) ?? choice);
    if (!name) return;
    const row: Row = choice === NEW ? { key: `new-${Date.now()}`, name } : { key: `${choice}-${Date.now()}`, stopId: choice, name, savedName: name };
    const at = Number(position);
    const index = Number.isInteger(at) && at >= 1 && at <= rows.length ? at - 1 : rows.length;
    const next = [...rows];
    next.splice(index, 0, row);
    setRows(next);
    setNewName("");
    setPosition("");
  };
  const rename = (index: number, name: string) => setRows(rows.map((row, other) => (other === index ? { ...row, name } : row)));
  const dirty =
    rows.length !== saved.length || rows.some((row, index) => row.stopId !== saved[index].stopId || row.name.trim() !== saved[index].name);

  // Leaving the page with changes that were not saved asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const entries: StopEntry[] = rows.map((row) => {
    if (!row.stopId) return { name: row.name.trim() };
    const name = row.name.trim();
    return name && name !== row.savedName ? { stopId: row.stopId, name } : { stopId: row.stopId };
  });

  return (
    <form className="glass glass--card form maintenance" action={formAction}>
      {state.kind === "refused" && (
        <p role="alert" className="notice notice--error">
          {state.message}
        </p>
      )}
      {savedHere && !dirty && (
        <p role="status" className="notice notice--success">
          Stop sequence saved. Passengers see it now.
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
      </div>

      <ol className="maintenance__list" aria-label="Stops in travel order">
        {rows.map((row, index) => (
          <li key={row.key}>
            <span className="maintenance__stop">
              <input
                className="maintenance__select"
                value={row.name}
                maxLength={100}
                aria-label={`Name of stop ${index + 1}`}
                onChange={(event) => rename(index, event.target.value)}
              />
              {!row.stopId && <span className="badge">New</span>}
            </span>
            <span className="maintenance__actions">
              <button type="button" className="btn btn--ghost" onClick={() => move(index, -1)} disabled={index === 0} aria-label={`Move ${row.name} up`}>
                ↑
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => move(index, 1)} disabled={index === rows.length - 1} aria-label={`Move ${row.name} down`}>
                ↓
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setRows(rows.filter((_, other) => other !== index))} aria-label={`Remove ${row.name}`}>
                ✕
              </button>
            </span>
          </li>
        ))}
      </ol>

      <fieldset className="maintenance__source">
        <legend>Add a stop</legend>
        <div className="maintenance__row">
          <div className="field">
            <label htmlFor="addStop">Stop</label>
            <select id="addStop" className="maintenance__select" value={choice} onChange={(event) => setChoice(event.target.value)}>
              <option value={NEW}>New stop…</option>
              {[...knownStops].map(([stopId, name]) => (
                <option key={stopId} value={stopId}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          {choice === NEW && (
            <div className="field">
              <label htmlFor="newStopName">Name of the new stop</label>
              <input id="newStopName" className="maintenance__select" value={newName} maxLength={100} onChange={(event) => setNewName(event.target.value)} />
            </div>
          )}
          <div className="field">
            <label htmlFor="addPosition">Position (empty: at the end)</label>
            <input id="addPosition" type="number" min={1} max={rows.length + 1} className="maintenance__select" value={position} onChange={(event) => setPosition(event.target.value)} />
          </div>
        </div>
        <button type="button" className="btn btn--outline" onClick={add} disabled={choice === NEW && !newName.trim()}>
          Add to the list
        </button>
      </fieldset>

      <p className="field__hint">
        Times follow their stop when it moves. Removing a stop deletes its times from every trip. Renaming a stop
        renames it on every line that uses it. A new stop has no times until you add them in Timetables.
      </p>
      {dirty && (
        <p role="status" className="notice notice--info">
          You have changes that are not saved yet. Press &quot;Save stop sequence&quot; to apply them; passengers and the
          map see them only after saving.
        </p>
      )}
      <input type="hidden" name="stops" value={JSON.stringify(entries)} />
      <button type="submit" className="btn btn--primary" disabled={pending || rows.length === 0 || !dirty} aria-busy={pending}>
        {pending && <span className="btn__spinner" aria-hidden="true" />}
        Save stop sequence
      </button>
    </form>
  );
}
