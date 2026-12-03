"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { checkTrip, normaliseTime } from "../../../lib/staff-maintenance";
import type { LineStop } from "../../../lib/core-api";
import type { MaintainedLine } from "../maintenance-data";
import {
  previewStopSequence,
  saveStopSequence,
  type StopEntry,
  type StopSequencePreview,
  type StopSequenceState,
  type TripNeedingTimes,
  type TypedStopTime,
} from "./actions";

/**
 * `trial`: changes are applied on this page only and never saved (2026-12-03, @hramos08, "for now"). The review
 * still asks `core` what a change does, which writes nothing.
 */
type Props = { lines: MaintainedLine[]; trial?: boolean };

/** A row of the editor: an existing stop, or a new stop to create when saving. */
type Row = { key: string; stopId?: string; name: string; savedName?: string };

const NEW = "__new__";
/** Identifier prefix of a stop created on the page in trial mode; `core` has never seen it. */
const TRIAL_NEW = "trial-new-";

const DAY_LABELS: Record<string, string> = { WEEKDAY: "Weekdays", SATURDAY: "Saturdays", SUNDAY_OR_HOLIDAY: "Sundays and holidays" };

/** The times of a trip as staff edit them, checked like the timetable grid (FR-010). */
function checkedTrip(trip: TripNeedingTimes, typed: string[] | undefined) {
  const times = trip.stops.map((stop, index) => typed?.[index] ?? stop.scheduledTime);
  const cells = checkTrip(times, trip.stops.map((stop) => stop.name), (trip.stops[0]?.dayOffset ?? 0) > 0);
  return { times, cells, valid: cells.every((cell) => !cell.error) };
}

/**
 * Staff editor for a direction's ordered stops (feature 003, US3): pick a line and direction, then add stops
 * (existing or new), rename, move or remove them. "Review changes" asks `core` what the change does (D-5): the
 * lines and directions it changes and the trips that need new times, which staff type here. Saving after the
 * confirmation replaces the sequences in `core`; the map and line pages show them at once (D-3, D-4).
 */
export function StopSequenceForm({ lines: savedLines, trial = false }: Props) {
  const router = useRouter();
  // Keys for rows and trial stops added on this page.
  const counter = useRef(0);
  const nextId = () => (counter.current += 1);
  const [state, formAction, pending] = useActionState(saveStopSequence, { kind: "idle" } as StopSequenceState);
  // Trial mode: the sequences changed on this page, by "line|direction", and the last change applied.
  const [trialStops, setTrialStops] = useState<Record<string, LineStop[]>>({});
  const [trialApplied, setTrialApplied] = useState<{ key: string; others: { lineId: string; directionId: string }[] } | null>(null);
  const lines = savedLines.map((item) => ({
    ...item,
    directions: item.directions.map((entry) => ({ ...entry, stops: trialStops[`${item.lineId}|${entry.directionId}`] ?? entry.stops })),
  }));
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
    const row: Row = choice === NEW ? { key: `new-${nextId()}`, name } : { key: `${choice}-${nextId()}`, stopId: choice, name, savedName: name };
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
    if (!dirty && Object.keys(trialStops).length === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, trialStops]);

  const entries: StopEntry[] = rows.map((row) => {
    if (!row.stopId || row.stopId.startsWith(TRIAL_NEW)) return { name: row.name.trim() };
    const name = row.name.trim();
    return name && name !== row.savedName ? { stopId: row.stopId, name } : { stopId: row.stopId };
  });

  // The review belongs to the exact list it was asked for; any edit of the list closes it.
  const reviewKey = `${selection}|${JSON.stringify(entries)}`;
  const [review, setReview] = useState<{ key: string; answer: StopSequencePreview } | null>(null);
  const [typed, setTyped] = useState<Record<string, string[]>>({});
  const [reviewing, setReviewing] = useState(false);
  const current = review?.key === reviewKey ? review.answer : null;
  const ask = async () => {
    setReviewing(true);
    setTyped({});
    try {
      setReview({ key: reviewKey, answer: await previewStopSequence(line.lineId, direction.directionId, entries, []) });
    } catch {
      setReview({ key: reviewKey, answer: { kind: "refused", message: "The network service is temporarily unavailable. Try again in a moment." } });
    } finally {
      setReviewing(false);
    }
  };

  const applyOnPage = () => {
    if (current?.kind !== "preview") return;
    const next = { ...trialStops };
    for (const change of current.changes) {
      // A new stop takes the identifier the page already gave it when another direction lists it too.
      next[`${change.lineId}|${change.directionId}`] = change.after.map((stop) => {
        if (stop.stopId) return { stopId: stop.stopId, name: stop.name };
        const known = rows.find((row) => row.stopId?.startsWith(TRIAL_NEW) && row.name.trim() === stop.name);
        return { stopId: known?.stopId ?? `${TRIAL_NEW}${nextId()}`, name: stop.name };
      });
    }
    // A rename with no change of order still shows on the page.
    if (!current.changes.some((change) => change.lineId === line.lineId && change.directionId === direction.directionId)) {
      next[selection] = rows.map((row) => ({ stopId: row.stopId ?? `${TRIAL_NEW}${nextId()}`, name: row.name.trim() }));
    }
    setTrialStops(next);
    setTrialApplied({
      key: selection,
      others: current.changes.filter((change) => `${change.lineId}|${change.directionId}` !== selection),
    });
    setReview(null);
  };
  const discardTrial = () => {
    setTrialStops({});
    setTrialApplied(null);
    setReview(null);
    setEdited(null);
  };

  // Other directions may have changed with this one: reload the page data after a save (D-5).
  useEffect(() => {
    if (state.kind === "saved") router.refresh();
  }, [state, router]);

  const label = (lineId: string, directionId: string) => {
    const owner = lines.find((item) => item.lineId === lineId);
    const target = owner?.directions.find((item) => item.directionId === directionId);
    return `${owner?.designation ?? lineId} · ${target?.label ?? directionId}`;
  };
  const trips = current?.kind === "preview" ? current.tripsNeedingTimes : [];
  const checkedTrips = trips.map((trip) => ({ trip, ...checkedTrip(trip, typed[trip.tripId]) }));
  const timesReady = checkedTrips.every((entry) => entry.valid);
  const stopTimes: TypedStopTime[] = checkedTrips.flatMap(({ trip, times, cells }) =>
    trip.stops.flatMap((stop, index) => {
      const time = normaliseTime(times[index]);
      const dayOffset = cells[index].dayOffset ?? stop.dayOffset;
      return time && (time !== stop.scheduledTime || dayOffset !== stop.dayOffset)
        ? [{ tripId: trip.tripId, stopId: stop.stopId, scheduledTime: time, dayOffset }]
        : [];
    }),
  );
  const savedOthers = savedHere ? state.changedDirections : [];

  const before = (change: { lineId: string; directionId: string; before: { name: string }[] }) =>
    trialStops[`${change.lineId}|${change.directionId}`] ?? change.before;

  return (
    <form
      className="glass glass--card form maintenance"
      action={trial ? undefined : formAction}
      onSubmit={trial ? (event) => event.preventDefault() : undefined}
    >
      {trial && (
        <p className="notice notice--info">
          <strong>Trial mode:</strong> changes are applied on this page only and are not saved. Passengers, the map and
          the line pages keep the saved network, and reloading this page brings it back.{" "}
          {Object.keys(trialStops).length > 0 && (
            <button type="button" className="btn btn--ghost" onClick={discardTrial}>
              Discard trial changes
            </button>
          )}
        </p>
      )}
      {trial && trialApplied?.key === selection && !dirty && (
        <p role="status" className="notice notice--success">
          Change applied only on this page; nothing was saved.
          {trialApplied.others.length > 0 && <> Also changed here: {trialApplied.others.map((item) => label(item.lineId, item.directionId)).join("; ")}.</>}
        </p>
      )}
      {state.kind === "refused" && (
        <p role="alert" className="notice notice--error">
          {state.message}
        </p>
      )}
      {savedHere && !dirty && (
        <p role="status" className="notice notice--success">
          Stop sequence saved. Passengers and the network map see it now.
          {savedOthers.length > 0 && <> Also changed: {savedOthers.map((item) => label(item.lineId, item.directionId)).join("; ")}.</>}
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
              {(!row.stopId || row.stopId.startsWith(TRIAL_NEW)) && <span className="badge">New</span>}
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
        renames it on every line that uses it. Moving or removing stops that other lines also run one after the other
        changes those lines too; the review lists them. A new stop has no times until you add them in Timetables.
      </p>
      {dirty && (
        <p role="status" className="notice notice--info">
          {trial ? (
            <>You have changes that are not applied yet. Press &quot;Review changes&quot; to see what they change, then apply them on this page.</>
          ) : (
            <>
              You have changes that are not saved yet. Press &quot;Review changes&quot; to see what they change, then confirm;
              passengers and the map see them only after saving.
            </>
          )}
        </p>
      )}
      {current?.kind === "refused" && (
        <p role="alert" className="notice notice--error">
          {current.message}
        </p>
      )}
      {current?.kind === "preview" && (
        <section className="notice notice--info maintenance__preview" aria-label="Changes before saving">
          <p>
            <strong>Before saving:</strong>{" "}
            {current.changes.length === 0 ? "the order of the stops does not change." : "these lines and directions will change."}
          </p>
          {current.changes.map((change) => (
            <div key={`${change.lineId}|${change.directionId}`}>
              <p>
                <strong>{label(change.lineId, change.directionId)}</strong>
                {change.propagated && <span className="badge">Also changes: it shares these stops</span>}
              </p>
              <p className="field__hint">Before: {before(change).map((stop) => stop.name).join(" · ")}</p>
              <p className="field__hint">After: {change.after.map((stop) => stop.name).join(" · ")}</p>
            </div>
          ))}
          {trips.length > 0 && (
            <p>
              {trips.length === 1 ? "1 trip needs new times" : `${trips.length} trips need new times`}: with the new order their times
              would go backwards. Type a time for each stop marked in red; no time is generated for you.
            </p>
          )}
          {checkedTrips.map(({ trip, times, cells }) => {
            const leaving = trip.stops[0]?.scheduledTime ?? "";
            return (
              <fieldset key={trip.tripId} className="maintenance__trip">
                <legend>
                  {label(trip.lineId, trip.directionId)} · {DAY_LABELS[trip.serviceDayType] ?? trip.serviceDayType} from {trip.effectiveFrom} · trip
                  leaving {leaving}
                </legend>
                <div className="maintenance__grid">
                  <table aria-label={`Trip leaving ${leaving}`}>
                    <tbody>
                      {trip.stops.map((stop, index) => {
                        const cell = cells[index];
                        const note = cell.error ?? (cell.dayOffset ? "Next day" : null);
                        const noteId = `${trip.tripId}-${index}`;
                        return (
                          <tr key={`${stop.stopId}-${index}`}>
                            <th scope="row">{stop.name}</th>
                            <td className={cell.error ? "maintenance__cell maintenance__cell--error" : "maintenance__cell"}>
                              <input
                                type="text"
                                inputMode="numeric"
                                placeholder="HH:MM"
                                maxLength={5}
                                aria-label={`Trip leaving ${leaving}, ${stop.name}`}
                                aria-invalid={cell.error ? true : undefined}
                                aria-describedby={note ? noteId : undefined}
                                value={times[index]}
                                onChange={(event) =>
                                  setTyped({ ...typed, [trip.tripId]: times.map((time, at) => (at === index ? event.target.value : time)) })
                                }
                              />
                              {note && (
                                <small id={noteId} className={cell.error ? "maintenance__cell-error" : "maintenance__cell-note"}>
                                  {note}
                                </small>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </fieldset>
            );
          })}
          <div className="maintenance__row">
            <button type="button" className="btn btn--ghost" onClick={() => setReview(null)}>
              Back to editing
            </button>
            {trial ? (
              <button type="button" className="btn btn--primary" onClick={applyOnPage}>
                Apply on this page
              </button>
            ) : (
              <button type="submit" className="btn btn--primary" disabled={pending || !timesReady} aria-busy={pending}>
                {pending && <span className="btn__spinner" aria-hidden="true" />}
                Confirm and save
              </button>
            )}
          </div>
        </section>
      )}
      <input type="hidden" name="stops" value={JSON.stringify(entries)} />
      <input type="hidden" name="stopTimes" value={JSON.stringify(stopTimes)} />
      {current?.kind !== "preview" && (
        <button type="button" className="btn btn--primary" onClick={ask} disabled={reviewing || rows.length === 0 || !dirty} aria-busy={reviewing}>
          {reviewing && <span className="btn__spinner" aria-hidden="true" />}
          Review changes
        </button>
      )}
    </form>
  );
}
