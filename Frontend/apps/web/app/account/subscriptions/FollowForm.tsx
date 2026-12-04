"use client";

import { unstable_rethrow } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import type { ServiceDayType } from "../../../lib/core-api";
import type { TargetKind } from "../../../lib/notifications-api";
import { Segmented } from "../../ui/Segmented";
import { useBloom } from "../../ui/useBloom";
import { followAction, tripChoices } from "./actions";
import { FORBIDDEN_TEXT, UNKNOWN_TEXT, type FollowState, type TripChoices } from "./state";

export type FollowLine = {
  lineId: string;
  designation: string;
  colour?: string;
  directions: { directionId: string; name: string }[];
  stops: { stopId: string; name: string }[];
};

const KINDS: { value: TargetKind; label: string }[] = [
  { value: "LINE", label: "Line" },
  { value: "STOP", label: "Stop" },
  { value: "TRIP", label: "Trip" },
];
const DAYS: { value: ServiceDayType; label: string }[] = [
  { value: "WEEKDAY", label: "Weekdays" },
  { value: "SATURDAY", label: "Saturdays" },
  { value: "SUNDAY_OR_HOLIDAY", label: "Sundays and holidays" },
];

const ERROR_TEXT: Partial<Record<FollowState["outcome"], string>> = {
  choose: "Choose what to follow first.",
  "not-found": "This line, stop or trip no longer exists.",
  "network-unavailable": "It could not be checked now, so nothing was saved. Try again in a moment.",
  forbidden: FORBIDDEN_TEXT,
  unknown: UNKNOWN_TEXT,
};

const INITIAL: FollowState = { outcome: "idle" };

async function follow(previous: FollowState, form: FormData): Promise<FollowState> {
  try {
    return await followAction(previous, form);
  } catch (failure) {
    unstable_rethrow(failure); // the redirect of an ended session
    return { outcome: "unknown" };
  }
}

/**
 * The form, or why there is none. Once shown it stays, with the lines it had, when the page is refreshed while the
 * network is unavailable; otherwise the choice and the answer of the form would be lost.
 */
export function FollowPanel({ lines }: { lines: FollowLine[] | null }) {
  const [known, setKnown] = useState(lines);
  if (lines !== null && lines !== known) setKnown(lines);
  if (known === null || known.length === 0) {
    return <p role="status">Lines and stops are temporarily unavailable, so nothing can be followed now.</p>;
  }
  return <FollowForm lines={known} />;
}

/** Chooses a line, a stop of a line, or a trip of a line, direction and kind of day (FR-001, FR-002). */
function FollowForm({ lines }: { lines: FollowLine[] }) {
  const [kind, setKind] = useState<TargetKind>("LINE");
  const [lineId, setLineId] = useState("");
  const [stopId, setStopId] = useState("");
  const [directionId, setDirectionId] = useState("");
  const [day, setDay] = useState<ServiceDayType>("WEEKDAY");
  const [tripId, setTripId] = useState("");
  // `query` names the choice the answer belongs to, so a new choice never shows the trips of an earlier one.
  const [answered, setAnswered] = useState<{ query: string; choices: TripChoices } | null>(null);
  const [state, submit, pending] = useActionState(follow, INITIAL);
  const linesBox = useRef<HTMLDivElement>(null);
  useBloom(linesBox, lineId);

  const line = lines.find((item) => item.lineId === lineId);
  const direction = line?.directions.find((item) => item.directionId === directionId) ?? line?.directions[0];
  const query = kind === "TRIP" && line && direction ? JSON.stringify([line.lineId, direction.directionId, day]) : "";
  const trips = answered?.query === query ? answered.choices : null;
  const targetId = kind === "LINE" ? lineId : kind === "STOP" ? stopId : tripId;

  useEffect(() => {
    if (!query) return;
    let current = true;
    const [ofLine, ofDirection, ofDay] = JSON.parse(query) as [string, string, string];
    tripChoices(ofLine, ofDirection, ofDay)
      .catch((): TripChoices => ({ kind: "unavailable" }))
      .then((choices) => {
        if (current) setAnswered({ query, choices });
      });
    return () => {
      current = false;
    };
  }, [query]);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    startTransition(() => submit(form));
  };

  const error = ERROR_TEXT[state.outcome];
  return (
    <form className="form follow-form" onSubmit={onSubmit} noValidate aria-label="Follow a line, stop or trip">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="targetId" value={targetId} />
      {error && (
        <p role="alert" className="notice notice--error">
          {error}
        </p>
      )}
      {(state.outcome === "subscribed" || state.outcome === "already") && (
        <p role="status" className="notice notice--success">
          {state.outcome === "subscribed" ? `${state.label} was added to what you follow.` : `You already followed ${state.label}.`}
        </p>
      )}

      <Segmented label="What to follow" options={KINDS} value={kind} onChange={(value) => setKind(value as TargetKind)} />

      <div className="field">
        <span id="follow-line" className="disruption-form__label">
          Line
        </span>
        <div ref={linesBox} className="board-lines" role="radiogroup" aria-labelledby="follow-line">
          {lines.map((item) => (
            <label
              key={item.lineId}
              className={`board-line${item.lineId === lineId ? " is-chosen" : ""}`}
              data-bloom={item.lineId}
              style={{ "--line": item.colour ?? "var(--ink)" } as CSSProperties}
            >
              <span className="bloom" aria-hidden="true">
                <span className="bloom__dot" />
              </span>
              <input
                type="radio"
                name="lineId"
                className="visually-hidden"
                value={item.lineId}
                checked={item.lineId === lineId}
                onChange={() => {
                  setLineId(item.lineId);
                  setStopId("");
                  setDirectionId("");
                  setTripId("");
                }}
              />
              <span className="board-line__mark" aria-hidden="true" />
              <span className="board-line__name">{item.designation}</span>
            </label>
          ))}
        </div>
      </div>

      {kind === "STOP" && (
        <div className="field">
          <label htmlFor="stopId">Stop</label>
          <select id="stopId" className="input input--plain" value={stopId} onChange={(event) => setStopId(event.target.value)}>
            <option value="">{line ? "Choose a stop" : "Choose a line first"}</option>
            {line?.stops.map((stop) => (
              <option key={stop.stopId} value={stop.stopId}>
                {stop.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {kind === "TRIP" && (
        <>
          <div className="field">
            <label htmlFor="directionId">Direction</label>
            <select
              id="directionId"
              className="input input--plain"
              value={direction?.directionId ?? ""}
              onChange={(event) => {
                setDirectionId(event.target.value);
                setTripId("");
              }}
            >
              {!line && <option value="">Choose a line first</option>}
              {line?.directions.map((item) => (
                <option key={item.directionId} value={item.directionId}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="serviceDayType">Kind of day</label>
            <select
              id="serviceDayType"
              className="input input--plain"
              value={day}
              onChange={(event) => {
                setDay(event.target.value as ServiceDayType);
                setTripId("");
              }}
            >
              {DAYS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="tripId">Trip</label>
            <select id="tripId" className="input input--plain" value={tripId} onChange={(event) => setTripId(event.target.value)}>
              <option value="">Choose a trip</option>
              {trips?.kind === "ready" &&
                trips.trips.map((trip) => (
                  <option key={trip.tripId} value={trip.tripId}>
                    {trip.text}
                  </option>
                ))}
            </select>
            {query && (
              <span className="field__hint" role="note">
                {trips === null && "Loading trips…"}
                {trips?.kind === "unavailable" && "Trips are temporarily unavailable."}
                {trips?.kind === "ready" && trips.trips.length === 0 && "There are no trips on this kind of day."}
              </span>
            )}
          </div>
        </>
      )}

      <button type="submit" className="btn btn--primary btn--block" disabled={pending} aria-busy={pending}>
        {pending && <span className="btn__spinner" aria-hidden="true" />}
        Follow
      </button>
    </form>
  );
}
