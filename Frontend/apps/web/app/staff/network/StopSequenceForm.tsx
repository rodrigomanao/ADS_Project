"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { checkTrip, normaliseTime } from "../../../lib/staff-maintenance";
import type { ServiceDayType, TimetableData } from "../../../lib/core-api";
import { clearTrialNetwork, nextTrialStopId, readTrialTimetables, TRIAL_NEW, useTrialNetwork, useTrialTimetables, writeTrialNetwork, type TrialTimetables } from "../../../lib/trial-network";
import { dropStops, insertStop, type Travel } from "../../../lib/trial-timetables";
import type { MaintainedLine } from "../maintenance-data";
import {
  loadDirectionTimetables,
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

/**
 * Another direction that runs straight between the same two stops as the place chosen for a new stop; `reverse` when
 * it runs between them the other way (2026-12-03, @hramos08: add the stop to the other lines there too).
 */
type Sharing = { key: string; reverse: boolean };

/** A row of the editor: an existing stop, or a new stop to create when saving; `also`: the other directions to add it to. */
type Row = { key: string; stopId?: string; name: string; savedName?: string; travel?: Travel; also?: Sharing[] };

const SERVICE_DAYS: ServiceDayType[] = ["WEEKDAY", "SATURDAY", "SUNDAY_OR_HOLIDAY"];
/** Whole minutes between two stops, as staff type them. */
const MINUTES = /^\d{1,3}$/;

const NEW = "__new__";
const AT_START = "__start__";
const AT_END = "__end__";

const DAY_LABELS: Record<string, string> = { WEEKDAY: "Weekdays", SATURDAY: "Saturdays", SUNDAY_OR_HOLIDAY: "Sundays and holidays" };

/** The times of a trip as staff edit them, checked like the timetable grid (FR-010). */
function checkedTrip(trip: TripNeedingTimes, typed: string[] | undefined) {
  const times = trip.stops.map((stop, index) => typed?.[index] ?? stop.scheduledTime);
  const cells = checkTrip(times, trip.stops.map((stop) => stop.name), (trip.stops[0]?.dayOffset ?? 0) > 0);
  return { times, cells, valid: cells.every((cell) => !cell.error) };
}

/**
 * Staff editor for a direction's ordered stops (feature 003, US3): pick a line and direction, then add stops
 * (existing or new) or remove them; stops cannot be moved or renamed (2026-12-03, @hramos08). "Review changes" asks `core` what the change does (D-5): the
 * lines and directions it changes and the trips that need new times, which staff type here. Saving after the
 * confirmation replaces the sequences in `core`; the map and line pages show them at once (D-3, D-4).
 */
export function StopSequenceForm({ lines: savedLines, trial = false }: Props) {
  const router = useRouter();
  // Keys for rows and trial stops added on this page.
  const counter = useRef(0);
  const nextKey = () => (counter.current += 1);
  const [state, formAction, pending] = useActionState(saveStopSequence, { kind: "idle" } as StopSequenceState);
  // Trial mode: the sequences changed on this page, by "line|direction", kept in this browser
  // (`lib/trial-network.ts`), and the last change applied.
  const trialNetwork = useTrialNetwork();
  const trialStops = trial ? trialNetwork : {};
  // Trial times may be kept without trial stops; either one can be discarded.
  const trialTimetablesKept = Object.keys(useTrialTimetables()).length > 0;
  const [trialApplied, setTrialApplied] = useState<{
    key: string;
    others: { lineId: string; directionId: string }[];
    recalculated: number;
    timesUnknown: boolean;
  } | null>(null);
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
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
  // Where the new stop goes: at the start, after a chosen stop of the list, or at the end (the default).
  const [place, setPlace] = useState(AT_END);
  // Trial mode: the minutes from the stop before and to the stop after, for the times of the added stop.
  const [toNew, setToNew] = useState("");
  const [toNext, setToNext] = useState("");
  const after = rows.findIndex((row) => row.key === place);
  const insertAt = place === AT_START ? 0 : after >= 0 ? after + 1 : rows.length;
  const placeValue = insertAt === rows.length ? AT_END : place;
  const asksToNew = trial && rows.length > 0 && insertAt > 0;
  const asksToNext = trial && rows.length > 0 && insertAt < rows.length;
  const minutesReady = (!asksToNew || MINUTES.test(toNew.trim())) && (!asksToNext || MINUTES.test(toNext.trim()));
  // Trial mode: the other directions that run straight from the stop before to the stop after (either way), and do not
  // have the chosen stop yet; staff may add the new stop to them too.
  const previousId = insertAt > 0 ? rows[insertAt - 1]?.stopId : undefined;
  const nextId = rows[insertAt]?.stopId;
  const sharing: Sharing[] =
    trial && previousId && nextId
      ? lines.flatMap((item) =>
          item.directions.flatMap((entry): Sharing[] => {
            const key = `${item.lineId}|${entry.directionId}`;
            if (key === selection || (choice !== NEW && entry.stops.some((stop) => stop.stopId === choice))) return [];
            const between = (from: string, to: string) => entry.stops.some((stop, index) => stop.stopId === from && entry.stops[index + 1]?.stopId === to);
            if (between(previousId, nextId)) return [{ key, reverse: false }];
            if (between(nextId, previousId)) return [{ key, reverse: true }];
            return [];
          }),
        )
      : [];
  // Offered by line, and only the lines that run between those two stops: this line's other direction, and each
  // other line with the directions of it that fit (2026-12-03, @hramos08: "only the lines that make sense").
  const sharingLines = [...new Set(sharing.map((item) => item.key.split("|")[0]))].map((lineOf) => {
    const owner = lines.find((item) => item.lineId === lineOf);
    const directions = sharing.filter((item) => item.key.split("|")[0] === lineOf);
    const labels = directions.map((item) => owner?.directions.find((entry) => entry.directionId === item.key.split("|")[1])?.label ?? item.key);
    return {
      lineId: lineOf,
      text: lineOf === line.lineId ? `This line, the other direction (${labels.join(", ")})` : `${owner?.designation ?? lineOf} (${labels.join(", ")})`,
    };
  });
  const [alsoLines, setAlsoLines] = useState<string[]>([]);

  const add = () => {
    const name = choice === NEW ? newName.trim() : (knownStops.get(choice) ?? choice);
    if (!name) return;
    if (!minutesReady) return;
    const travel: Travel | undefined =
      asksToNew || asksToNext
        ? { ...(asksToNew && { toNew: Number(toNew.trim()) }), ...(asksToNext && { toNext: Number(toNext.trim()) }) }
        : undefined;
    const base: Row = choice === NEW ? { key: `new-${nextKey()}`, name } : { key: `${choice}-${nextKey()}`, stopId: choice, name, savedName: name };
    const also = sharing.filter((item) => alsoLines.includes(item.key.split("|")[0]));
    const row: Row = { ...base, ...(travel && { travel }), ...(also.length > 0 && { also }) };
    const next = [...rows];
    next.splice(insertAt, 0, row);
    setRows(next);
    setNewName("");
    setPlace(AT_END);
    setToNew("");
    setToNext("");
    setAlsoLines([]);
  };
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

  const applyOnPage = async () => {
    if (current?.kind !== "preview") return;
    setApplyError(null);
    // Two stops added next to each other in one change: the minutes of the first would point at a stop that has no
    // times yet. Staff apply them one at a time.
    const added = rows.map((row) => Boolean(row.travel));
    if (added.some((isAdded, index) => isAdded && added[index + 1])) {
      setApplyError("Two new stops are next to each other. Add and apply the first one, then the second.");
      return;
    }
    const next = { ...trialStops };
    let taken = 0;
    const newId = () => nextTrialStopId(trialStops, (taken += 1));
    for (const change of current.changes) {
      // A new stop takes the identifier the page already gave it when another direction lists it too.
      next[`${change.lineId}|${change.directionId}`] = change.after.map((stop) => {
        if (stop.stopId) return { stopId: stop.stopId, name: stop.name };
        const known = rows.find((row) => row.stopId?.startsWith(TRIAL_NEW) && row.name.trim() === stop.name);
        return { stopId: known?.stopId ?? newId(), name: stop.name };
      });
    }
    // A rename with no change of order still shows on the page.
    if (!current.changes.some((change) => change.lineId === line.lineId && change.directionId === direction.directionId)) {
      next[selection] = rows.map((row) => ({ stopId: row.stopId ?? newId(), name: row.name.trim() }));
    }
    // A new stop also added to other directions between the same two stops, with the same identifier.
    const stopsOf = (key: string) => {
      const [lineOf, directionOf] = key.split("|");
      return next[key] ?? lines.find((item) => item.lineId === lineOf)?.directions.find((entry) => entry.directionId === directionOf)?.stops ?? [];
    };
    const alsoAdded: { key: string; index: number; reverse: boolean }[] = [];
    const edited = next[selection] ?? [];
    rows.forEach((row, index) => {
      const stop = edited.length === rows.length ? edited[index] : undefined;
      const previous = edited[index - 1]?.stopId;
      const following = edited[index + 1]?.stopId;
      if (!row.also || !stop || !previous || !following) return;
      for (const target of row.also) {
        const list = stopsOf(target.key);
        if (list.some((item) => item.stopId === stop.stopId)) continue;
        const [from, to] = target.reverse ? [following, previous] : [previous, following];
        const at = list.findIndex((item, position) => item.stopId === from && list[position + 1]?.stopId === to);
        if (at < 0) continue;
        next[target.key] = [...list.slice(0, at + 1), { stopId: stop.stopId, name: stop.name }, ...list.slice(at + 1)];
        alsoAdded.push({ key: target.key, index, reverse: target.reverse });
      }
    });

    // The times: each changed direction loses the times of its removed stops, and the edited direction gets times
    // for each added stop from the minutes staff gave (`lib/trial-timetables.ts`).
    setApplying(true);
    const timetables: TrialTimetables = { ...readTrialTimetables() };
    let recalculated = 0;
    let timesUnknown = false;
    const beforeMidnight: string[] = [];
    const directions = [
      ...new Set([...current.changes.map((change) => `${change.lineId}|${change.directionId}`), selection, ...alsoAdded.map((item) => item.key)]),
    ];
    try {
      for (const key of directions) {
        const [lineOf, directionOf] = key.split("|");
        let loaded: Partial<Record<ServiceDayType, TimetableData>> | null = {};
        if (SERVICE_DAYS.some((day) => !timetables[`${key}|${day}`])) {
          loaded = await loadDirectionTimetables(lineOf, directionOf).catch(() => null);
        }
        if (loaded === null) {
          timesUnknown = true;
          continue;
        }
        const sequence = next[key] ?? [];
        const kept = new Set(sequence.map((stop) => stop.stopId));
        for (const day of SERVICE_DAYS) {
          const base = timetables[`${key}|${day}`] ?? loaded[day];
          if (!base) continue;
          let timetable = dropStops(base, kept);
          if (key === selection && sequence.length === rows.length) {
            rows.forEach((row, index) => {
              if (!row.travel) return;
              const result = insertStop(timetable, sequence[index - 1]?.stopId ?? null, sequence[index + 1]?.stopId ?? null, sequence[index], row.travel);
              timetable = result.timetable;
              recalculated += result.changedTrips;
              beforeMidnight.push(...result.beforeMidnight);
            });
          }
          // The same minutes in the other directions it was added to; the other way round, they swap.
          for (const added of alsoAdded.filter((item) => item.key === key)) {
            const travel = rows[added.index].travel;
            const stop = edited[added.index];
            const previous = edited[added.index - 1].stopId;
            const following = edited[added.index + 1].stopId;
            if (!travel) continue;
            const result = added.reverse
              ? insertStop(timetable, following, previous, stop, { toNew: travel.toNext, toNext: travel.toNew })
              : insertStop(timetable, previous, following, stop, travel);
            timetable = result.timetable;
            recalculated += result.changedTrips;
            beforeMidnight.push(...result.beforeMidnight);
          }
          timetables[`${key}|${day}`] = timetable;
        }
      }
    } finally {
      setApplying(false);
    }
    if (beforeMidnight.length > 0) {
      setApplyError(
        `${beforeMidnight.length === 1 ? "1 trip" : `${beforeMidnight.length} trips`} would have to leave the new stop before the start of ` +
          "the service day. Use fewer minutes to the next stop.",
      );
      return;
    }

    writeTrialNetwork(next, timetables);
    setTrialApplied({
      key: selection,
      others: [
        ...current.changes.filter((change) => `${change.lineId}|${change.directionId}` !== selection),
        ...alsoAdded
          .filter((item) => !current.changes.some((change) => `${change.lineId}|${change.directionId}` === item.key))
          .map((item) => ({ lineId: item.key.split("|")[0], directionId: item.key.split("|")[1] })),
      ].filter((item, index, all) => all.findIndex((other) => other.lineId === item.lineId && other.directionId === item.directionId) === index),
      recalculated,
      timesUnknown,
    });
    setReview(null);
  };
  const discardTrial = () => {
    clearTrialNetwork();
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
      {/* No trial-mode note (removed 2026-12-03 at @hramos08's request); only the way to discard the trial changes. */}
      {trial && (Object.keys(trialStops).length > 0 || trialTimetablesKept) && (
        <div className="maintenance__row">
          <button type="button" className="btn btn--ghost" onClick={discardTrial}>
            Discard trial changes
          </button>
        </div>
      )}
      {trial && trialApplied?.key === selection && !dirty && (
        <p role="status" className="notice notice--success">
          Change applied only on this page and kept in this browser; nothing was saved.
          {trialApplied.others.length > 0 && <> Also changed here: {trialApplied.others.map((item) => label(item.lineId, item.directionId)).join("; ")}.</>}
          {trialApplied.recalculated > 0 && (
            <> The times of {trialApplied.recalculated === 1 ? "1 trip were" : `${trialApplied.recalculated} trips were`} recalculated.</>
          )}
          {trialApplied.timesUnknown && <> The timetables could not be loaded, so their times were not changed.</>}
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
              <span className="maintenance__stop-name">{row.name}</span>
              {(!row.stopId || row.stopId.startsWith(TRIAL_NEW)) && <span className="badge">New</span>}
              {row.also && <span className="badge">Also on {row.also.map((item) => label(...(item.key.split("|") as [string, string]))).join("; ")}</span>}
            </span>
            <span className="maintenance__actions">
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
            <label htmlFor="addPlace">Where to add it</label>
            <select id="addPlace" className="maintenance__select" value={placeValue} onChange={(event) => setPlace(event.target.value)}>
              {rows.length === 0 ? (
                <option value={AT_END}>At the start</option>
              ) : (
                <>
                  <option value={AT_START}>{`At the start, before ${rows[0].name}`}</option>
                  {rows.map((row, index) => (
                    <option key={row.key} value={index === rows.length - 1 ? AT_END : row.key}>
                      {`After ${row.name}${index === rows.length - 1 ? " (at the end)" : ""}`}
                    </option>
                  ))}
                </>
              )}
            </select>
          </div>
          {asksToNew && (
            <div className="field">
              <label htmlFor="toNew">Minutes from the stop before</label>
              <input id="toNew" type="number" min={0} max={999} inputMode="numeric" className="maintenance__select" value={toNew} onChange={(event) => setToNew(event.target.value)} />
            </div>
          )}
          {asksToNext && (
            <div className="field">
              <label htmlFor="toNext">Minutes to the stop after</label>
              <input id="toNext" type="number" min={0} max={999} inputMode="numeric" className="maintenance__select" value={toNext} onChange={(event) => setToNext(event.target.value)} />
            </div>
          )}
        </div>
        {sharingLines.length > 0 && (
          <fieldset className="maintenance__also">
            <legend>
              Also add it where other services run between {rows[insertAt - 1].name} and {rows[insertAt].name}?
            </legend>
            {sharingLines.map((item) => (
              <label key={item.lineId} className="maintenance__check">
                <input
                  type="checkbox"
                  checked={alsoLines.includes(item.lineId)}
                  onChange={(event) =>
                    setAlsoLines(event.target.checked ? [...alsoLines, item.lineId] : alsoLines.filter((lineOf) => lineOf !== item.lineId))
                  }
                />
                {item.text}
              </label>
            ))}
            <p className="field__hint">
              Leave them unticked to add the stop to this direction only. A ticked line gets the stop between the same two
              stops, with the same minutes (swapped in the other direction). Lines that do not run straight between these
              two stops are not offered.
            </p>
          </fieldset>
        )}
        {(asksToNew || asksToNext) && (
          <p className="field__hint">
            The times of the trips are recalculated from these minutes: the new stop comes that long after the stop
            before, and the following stops move to match. At the first position, the trips leave the new stop earlier.
          </p>
        )}
        <button type="button" className="btn btn--outline" onClick={add} disabled={(choice === NEW && !newName.trim()) || !minutesReady}>
          Add to the list
        </button>
      </fieldset>

      <p className="field__hint">
        Stops can be added and removed; they cannot be moved or renamed. Removing a stop deletes its times from every
        trip. Removing a stop that other lines also run between the same stops changes those lines too; the review lists
        them. A new stop has no times until you add them in Timetables.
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
          {rows.some((row) => row.also) && (
            <p>
              Also added on this page:{" "}
              {rows
                .filter((row) => row.also)
                .map((row) => `${row.name} to ${row.also!.map((item) => label(...(item.key.split("|") as [string, string]))).join(" and ")}`)
                .join("; ")}
              .
            </p>
          )}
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
          {applyError && (
            <p role="alert" className="notice notice--error">
              {applyError}
            </p>
          )}
          <div className="maintenance__row">
            <button type="button" className="btn btn--ghost" onClick={() => setReview(null)}>
              Back to editing
            </button>
            {trial ? (
              <button type="button" className="btn btn--primary" onClick={applyOnPage} disabled={applying} aria-busy={applying}>
                {applying && <span className="btn__spinner" aria-hidden="true" />}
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
