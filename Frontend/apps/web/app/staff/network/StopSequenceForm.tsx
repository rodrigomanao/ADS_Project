"use client";

import { useRouter } from "next/navigation";
import gsap from "gsap";
import { useActionState, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { checkTrip, normaliseTime } from "../../../lib/staff-maintenance";
import { MaintenanceSwitch } from "../MaintenanceSwitch";
import { ChoiceList } from "../../ui/ChoiceList";
import { SavedCard } from "../../ui/SavedCard";
import { CloseIcon, MinusIcon, PlusIcon } from "../../ui/icons";
import { Segmented } from "../../ui/Segmented";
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

type Props = { lines: MaintainedLine[] };

/** Minutes from the stop before to an added stop, and from it to the stop after. */
type Travel = { toNew?: number; toNext?: number };

/**
 * A row of the editor: an existing stop, or a new stop to create when saving. For an added stop, `travel` gives its
 * times and `also` the other directions ("line|direction") that `core` adds it to (2026-12-03, @hramos08).
 */
type Row = { key: string; stopId?: string; name: string; savedName?: string; travel?: Travel; also?: string[] };
/** Whole minutes between two stops, as staff type them. */
const MINUTES = /^\d{1,3}$/;

const NEW = "__new__";
const AT_START = "__start__";
const AT_END = "__end__";

const COLOURS = ["var(--line-red)", "var(--line-blue)", "var(--line-green)"];

function moves(): boolean {
  return typeof window.matchMedia === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Whole minutes between two stops, with − and + (2026-12-04): the label names the stops in the route above it. */
function MinutesField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (value: string) => void }) {
  const current = Number.parseInt(value, 10);
  const step = (by: number) => onChange(String(Math.min(999, Math.max(0, (Number.isNaN(current) ? 0 : current) + by))));
  return (
    <span className="delay-stepper maint__minutes">
      <button type="button" className="time-field__step" aria-label={`${label}: one less`} onClick={() => step(-1)}>
        <MinusIcon />
      </button>
      <label htmlFor={id} className="visually-hidden">
        {label}
      </label>
      <input
        id={id}
        type="number"
        min={0}
        max={999}
        inputMode="numeric"
        placeholder="–"
        className="delay-stepper__input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <span className="delay-stepper__unit" aria-hidden="true">
        min
      </span>
      <button type="button" className="time-field__step" aria-label={`${label}: one more`} onClick={() => step(1)}>
        <PlusIcon />
      </button>
    </span>
  );
}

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
export function StopSequenceForm({ lines }: Props) {
  const router = useRouter();
  // Keys for rows added on this page.
  const counter = useRef(0);
  const nextKey = () => (counter.current += 1);
  const [state, formAction, pending] = useActionState(saveStopSequence, { kind: "idle" } as StopSequenceState);
  // The saved card closes with "Keep editing"; it belongs to one save.
  const [closedSave, setClosedSave] = useState<StopSequenceState | null>(null);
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
  // The minutes from the stop before and to the stop after, for the times of the added stop (2026-12-03).
  const [toNew, setToNew] = useState("");
  const [toNext, setToNext] = useState("");
  const after = rows.findIndex((row) => row.key === place);
  const insertAt = place === AT_START ? 0 : after >= 0 ? after + 1 : rows.length;
  const placeValue = insertAt === rows.length ? AT_END : place;
  const asksToNew = rows.length > 0 && insertAt > 0;
  const asksToNext = rows.length > 0 && insertAt < rows.length;
  const minutesReady = (!asksToNew || MINUTES.test(toNew.trim())) && (!asksToNext || MINUTES.test(toNext.trim()));
  // The other directions that run straight from the stop before to the stop after (either way), and do not have the
  // chosen stop yet; staff may add the new stop to them too, and `core` checks it again when saving.
  const previousId = insertAt > 0 ? rows[insertAt - 1]?.stopId : undefined;
  const nextId = rows[insertAt]?.stopId;
  const sharing: string[] =
    previousId && nextId
      ? lines.flatMap((item) =>
          item.directions.flatMap((entry) => {
            const key = `${item.lineId}|${entry.directionId}`;
            if (key === selection || (choice !== NEW && entry.stops.some((stop) => stop.stopId === choice))) return [];
            const between = (from: string, to: string) => entry.stops.some((stop, index) => stop.stopId === from && entry.stops[index + 1]?.stopId === to);
            return between(previousId, nextId) || between(nextId, previousId) ? [key] : [];
          }),
        )
      : [];
  // Offered by line, and only the lines that run between those two stops: this line's other direction, and each
  // other line with the directions of it that fit (2026-12-03, @hramos08: "only the lines that make sense").
  const sharingLines = [...new Set(sharing.map((key) => key.split("|")[0]))].map((lineOf) => {
    const owner = lines.find((item) => item.lineId === lineOf);
    const directions = sharing.filter((key) => key.split("|")[0] === lineOf);
    const labels = directions.map((key) => owner?.directions.find((entry) => entry.directionId === key.split("|")[1])?.label ?? key);
    return {
      lineId: lineOf,
      text: lineOf === line.lineId ? `This line, the other direction (${labels.join(", ")})` : `${owner?.designation ?? lineOf} (${labels.join(", ")})`,
    };
  });
  const [alsoLines, setAlsoLines] = useState<string[]>([]);

  // Choosing where to add from the route (2026-12-04): the + between two stops picks the place, and the route shows
  // the stop to add there until it is added.
  const addCard = useRef<HTMLElement>(null);
  const [adding, setAdding] = useState(false);
  const pickPlace = (value: string) => {
    setPlace(value);
    setAdding(true);
    addCard.current?.scrollIntoView?.({ behavior: moves() ? "smooth" : "auto", block: "center" });
    addCard.current?.querySelector<HTMLElement>("#newStopName, #addStop")?.focus({ preventScroll: true });
  };

  const add = () => {
    const name = choice === NEW ? newName.trim() : (knownStops.get(choice) ?? choice);
    if (!name) return;
    if (!minutesReady) return;
    const travel: Travel | undefined =
      asksToNew || asksToNext
        ? { ...(asksToNew && { toNew: Number(toNew.trim()) }), ...(asksToNext && { toNext: Number(toNext.trim()) }) }
        : undefined;
    const base: Row = choice === NEW ? { key: `new-${nextKey()}`, name } : { key: `${choice}-${nextKey()}`, stopId: choice, name, savedName: name };
    const also = sharing.filter((key) => alsoLines.includes(key.split("|")[0]));
    const row: Row = { ...base, ...(travel && { travel }), ...(also.length > 0 && { also }) };
    const next = [...rows];
    next.splice(insertAt, 0, row);
    setRows(next);
    setNewName("");
    setPlace(AT_END);
    setToNew("");
    setToNext("");
    setAlsoLines([]);
    setAdding(false);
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

  // The minutes go with the stop where they still apply: after other edits a stop may have become the first or last.
  const entries: StopEntry[] = rows.map((row, index) => {
    const name = row.name.trim();
    const base: StopEntry = !row.stopId ? { name } : name && name !== row.savedName ? { stopId: row.stopId, name } : { stopId: row.stopId };
    return {
      ...base,
      ...(row.travel?.toNew !== undefined && index > 0 && { minutesFromPrevious: row.travel.toNew }),
      ...(row.travel?.toNext !== undefined && index < rows.length - 1 && { minutesToNext: row.travel.toNext }),
      ...(row.also &&
        row.also.length > 0 && { alsoIn: row.also.map((key) => ({ lineId: key.split("|")[0], directionId: key.split("|")[1] })) }),
    };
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

  // Two added stops next to each other: the minutes of the first would point at a stop that has no times yet.
  const added = rows.map((row) => Boolean(row.travel));
  const besideEachOther = added.some((isAdded, index) => isAdded && added[index + 1]);

  const colour = COLOURS[lines.findIndex((item) => item.lineId === line.lineId)] ?? "var(--ink)";

  // Motion (GSAP): a direction's stops settle in along the rail; an added stop lights up; a removed stop fades out
  // before it leaves the list; the review opens. None with reduced motion.
  const rail = useRef<HTMLOListElement>(null);
  const reviewBox = useRef<HTMLElement>(null);
  const shownSelection = useRef<string | null>(null);
  const knownKeys = useRef<Set<string>>(new Set());
  useLayoutEffect(() => {
    const list = rail.current;
    const fresh = shownSelection.current !== selection;
    shownSelection.current = selection;
    const before = knownKeys.current;
    knownKeys.current = new Set(rows.map((row) => row.key));
    if (!list || !moves()) return;
    if (fresh) {
      const tween = gsap.fromTo(
        list.querySelectorAll(":scope > li"),
        { opacity: 0, x: -8 },
        { opacity: 1, x: 0, duration: 0.35, ease: "power3.out", stagger: { amount: 0.3 }, clearProps: "opacity,transform" },
      );
      return () => {
        tween.kill();
      };
    }
    const added = rows.filter((row) => !before.has(row.key)).map((row) => list.querySelector(`[data-key="${CSS.escape(row.key)}"]`));
    if (added.length === 0) return;
    const tween = gsap.fromTo(
      added,
      { opacity: 0, y: -6, backgroundColor: "rgba(242, 165, 45, 0.3)" },
      { opacity: 1, y: 0, backgroundColor: "rgba(242, 165, 45, 0)", duration: 1.2, ease: "power2.out", clearProps: "all" },
    );
    return () => {
      tween.kill();
    };
  }, [rows, selection]);
  const removeRow = (index: number) => {
    const item = rail.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(rows[index].key)}"]`);
    const done = () => setRows(rows.filter((_, other) => other !== index));
    if (!item || !moves()) return done();
    gsap.to(item, { opacity: 0, x: 12, duration: 0.18, ease: "power2.in", onComplete: done });
  };
  useLayoutEffect(() => {
    if (current?.kind !== "preview" || !reviewBox.current || !moves()) return;
    const tween = gsap.fromTo(
      reviewBox.current,
      { opacity: 0, y: 12 },
      { opacity: 1, y: 0, duration: 0.45, ease: "power3.out", clearProps: "opacity,transform" },
    );
    reviewBox.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    return () => {
      tween.kill();
    };
  }, [current]);

  // What is still needed before the stop can be added, said next to the button (2026-12-04: a disabled button
  // alone looked like it was loading).
  const missing =
    choice === NEW && !newName.trim()
      ? "Type the name of the new stop."
      : asksToNew && !MINUTES.test(toNew.trim())
        ? `Give the minutes from ${rows[insertAt - 1].name}.`
        : asksToNext && !MINUTES.test(toNext.trim())
          ? `Give the minutes to ${rows[insertAt].name}.`
          : null;

  // The stop being added, drawn where it will go (not a stop of the list yet, so hidden from assistive technology).
  const ghost = (
    <li key="ghost" className="maint-route__stop maint-route__ghost" aria-hidden="true">
      <span className="maint-route__dot" />
      <span className="maintenance__stop">
        <span>{(choice === NEW ? newName.trim() : knownStops.get(choice)) || "New stop"}</span>
        <span className="badge">Adding here</span>
      </span>
    </li>
  );

  return (
    <form className="maint form" action={formAction}>
      <aside className="glass glass--card maint__controls enter" style={{ ["--i" as string]: 2 }} aria-label="Choose the direction">
        <MaintenanceSwitch current="network" />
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
        <details className="maint__help">
          <summary>How changes work</summary>
          <p>
            Stops can be added and removed; they cannot be moved or renamed. An added stop gets its times from the
            minutes you give, in every trip that runs between its two neighbours. Removing a stop deletes its times from
            every trip. Removing a stop that other lines also run between the same stops changes those lines too; the
            review lists them.
          </p>
        </details>
      </aside>

      <div className="maint__main enter" style={{ ["--i" as string]: 3 }}>
      <header className="maint__head" style={{ "--line": colour } as CSSProperties}>
        <h2 className="maint__title">
          <span className="board-line__mark" aria-hidden="true" />
          {line.designation}
          <span className="maint__towards">{direction.label}</span>
        </h2>
        <ul className="maint__facts" aria-label="Stops summary">
          <li>
            <strong>{rows.length}</strong> {rows.length === 1 ? "stop" : "stops"}
          </li>
          {dirty && <li className="is-changed">Edited</li>}
        </ul>
      </header>
      <section className="glass glass--card maint-route" style={{ "--line": colour } as CSSProperties}>
      <ol ref={rail} className="maint-route__list" aria-label="Stops in travel order">
        {rows.length > 0 && (
          <li className="maint-route__gap" role="presentation">
            <button type="button" className="maint-route__insert" aria-label={`Add a stop before ${rows[0].name}`} onClick={() => pickPlace(AT_START)}>
              <PlusIcon />
            </button>
          </li>
        )}
        {rows.flatMap((row, index) => [
          ...(adding && insertAt === index ? [ghost] : []),
          <li key={row.key} data-key={row.key} className={`maint-route__stop${row.stopId ? "" : " is-new"}`}>
            <span className="maint-route__dot" aria-hidden="true" />
            <span className="maintenance__stop">
              <span className="maintenance__stop-name">{row.name}</span>
              {!row.stopId && <span className="badge">New</span>}
              {row.also && <span className="badge">Also on {row.also.map((key) => label(...(key.split("|") as [string, string]))).join("; ")}</span>}
            </span>
            <span className="maintenance__actions">
              <button type="button" className="maint-grid__action maint-grid__action--remove" onClick={() => removeRow(index)} aria-label={`Remove ${row.name}`}>
                <CloseIcon />
              </button>
            </span>
            <button
              type="button"
              className="maint-route__insert maint-route__insert--after"
              aria-label={`Add a stop after ${row.name}`}
              onClick={() => pickPlace(index === rows.length - 1 ? AT_END : row.key)}
            >
              <PlusIcon />
            </button>
          </li>,
        ])}
        {adding && insertAt === rows.length && ghost}
      </ol>
      </section>

      <section ref={addCard} className="glass glass--card maint__add-stop" aria-labelledby="addStopTitle">
        <h3 id="addStopTitle" className="maint__add-title">
          <PlusIcon />
          Add a stop
        </h3>

        <div className="maint__step">
          <span className="maint__step-number" aria-hidden="true">
            1
          </span>
          <div className="maint__step-body">
            <Segmented
              label="Kind of stop"
              options={[
                { value: NEW, label: "New stop" },
                { value: "existing", label: "Existing stop" },
              ]}
              value={choice === NEW ? NEW : "existing"}
              onChange={(kind) => {
                setAdding(true);
                setChoice(kind === NEW ? NEW : (choice !== NEW ? choice : ([...knownStops.keys()].find((id) => !rows.some((row) => row.stopId === id)) ?? [...knownStops.keys()][0])));
              }}
            />
            {choice === NEW ? (
              <div className="field">
                <label htmlFor="newStopName">Name of the new stop</label>
                <input
                  id="newStopName"
                  className="maint__input"
                  value={newName}
                  maxLength={100}
                  placeholder="For example, Praça da Canção"
                  onChange={(event) => {
                    setAdding(true);
                    setNewName(event.target.value);
                  }}
                />
              </div>
            ) : (
              <div className="field">
                <label htmlFor="addStop">Stop</label>
                <select id="addStop" className="maint__input maint__select" value={choice} onChange={(event) => setChoice(event.target.value)}>
                  {[...knownStops].map(([stopId, name]) => (
                    <option key={stopId} value={stopId}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        <div className="maint__step">
          <span className="maint__step-number" aria-hidden="true">
            2
          </span>
          <div className="maint__step-body field">
            <label htmlFor="addPlace">Where to add it</label>
            <select
              id="addPlace"
              className="maint__input maint__select"
              value={placeValue}
              onChange={(event) => {
                setAdding(true);
                setPlace(event.target.value);
              }}
            >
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
            <span className="field__hint">Or press + between two stops of the route.</span>
          </div>
        </div>

        {(asksToNew || asksToNext) && (
          <div className="maint__step">
            <span className="maint__step-number" aria-hidden="true">
              3
            </span>
            <div className="maint__step-body">
              <span className="disruption-form__label">Travel time</span>
              <div className="maint__span" style={{ "--line": colour } as CSSProperties}>
                {asksToNew && (
                  <>
                    <span className="maint__span-stop">{rows[insertAt - 1].name}</span>
                    <MinutesField id="toNew" label="Minutes from the stop before" value={toNew} onChange={setToNew} />
                  </>
                )}
                <span className="maint__span-stop maint__span-stop--new">{(choice === NEW ? newName.trim() : knownStops.get(choice)) || "New stop"}</span>
                {asksToNext && (
                  <>
                    <MinutesField id="toNext" label="Minutes to the stop after" value={toNext} onChange={setToNext} />
                    <span className="maint__span-stop">{rows[insertAt].name}</span>
                  </>
                )}
              </div>
              <span className="field__hint">The trips&apos; times follow from these minutes; later stops move to match.</span>
            </div>
          </div>
        )}

        {sharingLines.length > 0 && (
          <fieldset className="maintenance__also maint__also">
            <legend>
              Also add it where other services run between {rows[insertAt - 1].name} and {rows[insertAt].name}?
            </legend>
            <div className="maint__also-options">
              {sharingLines.map((item) => (
                <label key={item.lineId} className="maint__chip">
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
            </div>
            <p className="field__hint">Same minutes, swapped in the other direction. Leave them off to change this direction only.</p>
          </fieldset>
        )}

        <div className="maint__add-actions">
          <button
            type="button"
            className="btn btn--primary maint__add-button"
            onClick={add}
            disabled={Boolean(missing)}
            aria-describedby={missing ? "addMissing" : undefined}
          >
            <PlusIcon />
            Add to the list
          </button>
          {missing && (
            <span id="addMissing" className="maint__missing">
              {missing}
            </span>
          )}
        </div>
      </section>
      {dirty && (
        <p role="status" className="notice notice--info">
          You have changes that are not saved yet. Press &quot;Review changes&quot; to see what they change, then confirm;
          passengers and the map see them only after saving.
        </p>
      )}
      {current?.kind === "refused" && (
        <p role="alert" className="notice notice--error">
          {current.message}
        </p>
      )}
      {current?.kind === "preview" && (
        <section ref={reviewBox} className="glass glass--card maint__preview" aria-label="Changes before saving">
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
              <p className="field__hint">Before: {change.before.map((stop) => stop.name).join(" · ")}</p>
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
          {state.kind === "refused" && !pending && (
            <p role="alert" className="notice notice--error">
              {state.message}
            </p>
          )}
          {besideEachOther && (
            <p role="alert" className="notice notice--error">
              Two new stops are next to each other. Save the first one, then add the second.
            </p>
          )}
          <div className="maintenance__row">
            <button
              type="button"
              className="btn btn--ghost maint__discard"
              onClick={() => {
                setEdited(null);
                setReview(null);
              }}
            >
              Discard changes
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => setReview(null)}>
              Back to editing
            </button>
            <button type="submit" className="btn btn--primary" disabled={pending || !timesReady || besideEachOther} aria-busy={pending}>
              {pending && <span className="btn__spinner" aria-hidden="true" />}
              Confirm and save
            </button>
          </div>
        </section>
      )}
      {savedHere && !dirty && closedSave !== state && (
        <SavedCard title="Stop sequence saved" onDone={() => setClosedSave(state)}>
          Passengers and the network map see it now.
          {savedOthers.length > 0 && <> Also changed: {savedOthers.map((item) => label(item.lineId, item.directionId)).join("; ")}.</>}
        </SavedCard>
      )}
      <input type="hidden" name="stops" value={JSON.stringify(entries)} />
      <input type="hidden" name="stopTimes" value={JSON.stringify(stopTimes)} />
      {current?.kind !== "preview" && (
        <div className="maint__bar">
          <span className="maint__bar-text">{dirty ? "Review what your changes do, then save." : "No changes yet."}</span>
          {dirty && (
            <button
              type="button"
              className="btn btn--ghost maint__discard"
              onClick={() => {
                setEdited(null);
                setReview(null);
              }}
            >
              Discard changes
            </button>
          )}
          <button type="button" className="btn btn--primary" onClick={ask} disabled={reviewing || rows.length === 0 || !dirty} aria-busy={reviewing}>
            {reviewing && <span className="btn__spinner" aria-hidden="true" />}
            Review changes
          </button>
        </div>
      )}
      </div>
    </form>
  );
}
