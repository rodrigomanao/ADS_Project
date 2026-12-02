"use client";

import { unstable_rethrow } from "next/navigation";
import { startTransition, useActionState, useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { TripChoice, TripChoices } from "../../api/staff/trips/route";
import type { DisruptionScope, DisruptionType } from "../../../lib/disruptions-api";
import { Segmented } from "../../ui/Segmented";
import { recordAction } from "./actions";
import { initialCreateState, type CreateState } from "./state";

export type FormLine = { lineId: string; designation: string; stops: { stopId: string; name: string }[] };

type Props = { lines: FormLine[]; today: string; requestId: string };

type Values = {
  lineId: string;
  serviceDate: string;
  tripId: string;
  stopId: string;
  periodStart: string;
  periodEnd: string;
  delayMinutes: string;
  affectedStopIds: string[];
  notice: string;
};

/** `query` names the line and day the answer belongs to, so a new choice never shows the trips of the old one. */
type Trips = { query: string; kind: "ready" | "unavailable" | "signed-out"; trips: TripChoice[] };

const TYPES: { value: DisruptionType; label: string }[] = [
  { value: "DELAY", label: "Delay" },
  { value: "CANCELLATION", label: "Cancellation" },
  { value: "DIVERSION", label: "Diversion" },
  { value: "STOP", label: "Stop not served" },
];
const SCOPES: { value: DisruptionScope; label: string }[] = [
  { value: "LINE", label: "Line" },
  { value: "TRIP", label: "Trip" },
];
const MAX_NOTICE = 500;

/** Fields whose errors are shown next to them; the others go to the message at the top. */
const SHOWN = ["lineId", "serviceDate", "tripId", "stopId", "periodStart", "periodEnd", "delayMinutes", "affectedStopIds", "notice"];

function emptyValues(today: string): Values {
  return {
    lineId: "",
    serviceDate: today,
    tripId: "",
    stopId: "",
    periodStart: "",
    periodEnd: "",
    delayMinutes: "",
    affectedStopIds: [],
    notice: "",
  };
}

/** Records a disruption (FR-001 to FR-007). The values are kept until it is recorded. */
export function DisruptionForm({ lines, today, requestId }: Props) {
  const [type, setType] = useState<DisruptionType>("DELAY");
  const [chosenScope, setScope] = useState<DisruptionScope>("LINE");
  const [values, setValues] = useState(() => emptyValues(today));
  const [answered, setTrips] = useState<Trips | null>(null);
  const [state, submit, pending] = useActionState(
    async (previous: CreateState, form: FormData) => {
      let next: CreateState;
      try {
        next = await recordAction(previous, form);
      } catch (failure) {
        unstable_rethrow(failure); // the redirect of an ended session
        // No answer from this server: the same key, so trying again cannot record twice.
        return { ...previous, outcome: "unknown", fieldErrors: {} } satisfies CreateState;
      }
      if (next.outcome === "created" || next.outcome === "repeated") setValues(emptyValues(today));
      return next;
    },
    initialCreateState(requestId),
  );

  const scope = type === "STOP" ? "STOP" : chosenScope;
  const ofTrip = scope === "TRIP";
  const set = (change: Partial<Values>) => setValues((current) => ({ ...current, ...change }));

  const query =
    ofTrip && values.lineId && values.serviceDate
      ? new URLSearchParams({ lineId: values.lineId, serviceDate: values.serviceDate }).toString()
      : "";
  const trips = answered && answered.query === query ? answered : null;

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    fetch(`/api/staff/trips?${query}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (response.status === 401 || response.status === 403) {
          setTrips({ query, kind: "signed-out", trips: [] });
          return;
        }
        const body = (await response.json().catch(() => null)) as TripChoices | null;
        const ready = response.ok && body !== null && Array.isArray(body.trips);
        setTrips({ query, kind: ready ? "ready" : "unavailable", trips: ready ? body.trips : [] });
      })
      .catch((error: unknown) => {
        if ((error as { name?: string }).name !== "AbortError") setTrips({ query, kind: "unavailable", trips: [] });
      });
    return () => controller.abort();
  }, [query]);

  const line = lines.find((item) => item.lineId === values.lineId);
  const allStops = [...new Map(lines.flatMap((item) => item.stops).map((stop) => [stop.stopId, stop])).values()].sort((a, b) =>
    a.name.localeCompare(b.name, "pt"),
  );
  const stopChoices = ofTrip ? (trips?.trips.find((trip) => trip.tripId === values.tripId)?.stops ?? []) : (line?.stops ?? []);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    startTransition(() => submit(form));
  };

  const error = (field: string) => (state.outcome === "invalid" ? state.fieldErrors[field] : undefined);
  const aria = (field: string) => ({
    id: field,
    name: field,
    className: "input input--plain",
    "aria-invalid": error(field) ? (true as const) : undefined,
    "aria-describedby": error(field) ? `${field}-error` : undefined,
  });
  const field = (name: string, label: string, control: ReactNode, hint?: string) => (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      {control}
      {hint && <span className="field__hint">{hint}</span>}
      {error(name) && (
        <span id={`${name}-error`} className="field__error">
          {error(name)}
        </span>
      )}
    </div>
  );

  const otherErrors = Object.entries(state.fieldErrors).filter(([name]) => !SHOWN.includes(name));

  return (
    <form className="form disruption-form" onSubmit={onSubmit} noValidate data-request-id={requestId} aria-label="Record a disruption">
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="scope" value={scope} />
      <Message state={state} others={otherErrors.map(([, message]) => message)} />

      <Segmented label="Type" options={TYPES} value={type} onChange={(value) => setType(value as DisruptionType)} />
      {type !== "STOP" && (
        <Segmented
          label="Applies to"
          options={SCOPES}
          value={chosenScope}
          onChange={(value) => {
            setScope(value as DisruptionScope);
            set({ affectedStopIds: [] });
          }}
        />
      )}

      {scope !== "STOP" &&
        field(
          "lineId",
          "Line",
          <select {...aria("lineId")} value={values.lineId} onChange={(event) => set({ lineId: event.target.value, tripId: "", affectedStopIds: [] })}>
            <option value="">Choose a line</option>
            {lines.map((item) => (
              <option key={item.lineId} value={item.lineId}>
                {item.designation}
              </option>
            ))}
          </select>,
        )}

      {ofTrip && (
        <>
          {field(
            "serviceDate",
            "Service day",
            <input
              {...aria("serviceDate")}
              type="date"
              value={values.serviceDate}
              onChange={(event) => set({ serviceDate: event.target.value, tripId: "", affectedStopIds: [] })}
            />,
            "A trip after midnight belongs to the day on which it started.",
          )}
          {field(
            "tripId",
            "Trip",
            <select
              {...aria("tripId")}
              value={values.tripId}
              onChange={(event) => set({ tripId: event.target.value, affectedStopIds: [] })}
            >
              <option value="">Choose a trip</option>
              {trips?.trips.map((trip) => (
                <option key={trip.tripId} value={trip.tripId}>
                  {`${trip.departure} ${trip.origin} → ${trip.destination}`}
                </option>
              ))}
            </select>,
          )}
          {query && (
            <p className="field__hint" role="note">
              {trips === null && "Loading trips…"}
              {trips?.kind === "unavailable" && "Trips are temporarily unavailable."}
              {trips?.kind === "signed-out" && "Your session has ended. Sign in again."}
              {trips?.kind === "ready" && trips.trips.length === 0 && "There are no trips on this day."}
            </p>
          )}
        </>
      )}

      {scope === "STOP" &&
        field(
          "stopId",
          "Stop",
          <select {...aria("stopId")} value={values.stopId} onChange={(event) => set({ stopId: event.target.value })}>
            <option value="">Choose a stop</option>
            {allStops.map((stop) => (
              <option key={stop.stopId} value={stop.stopId}>
                {stop.name}
              </option>
            ))}
          </select>,
          "It applies to every line at this stop.",
        )}

      {!ofTrip && (
        <div className="disruption-form__period">
          {field(
            "periodStart",
            "Start",
            <input
              {...aria("periodStart")}
              type="datetime-local"
              value={values.periodStart}
              onChange={(event) => set({ periodStart: event.target.value })}
            />,
          )}
          {field(
            "periodEnd",
            "End",
            <input
              {...aria("periodEnd")}
              type="datetime-local"
              value={values.periodEnd}
              onChange={(event) => set({ periodEnd: event.target.value })}
            />,
            "Lisbon time; the end is not included.",
          )}
        </div>
      )}

      {type === "DELAY" &&
        field(
          "delayMinutes",
          "Delay (minutes)",
          <input
            {...aria("delayMinutes")}
            type="text"
            inputMode="numeric"
            value={values.delayMinutes}
            onChange={(event) => set({ delayMinutes: event.target.value })}
          />,
          "1 to 180.",
        )}

      {type === "DIVERSION" && (
        <fieldset
          className="field disruption-form__stops"
          role="group"
          aria-describedby={error("affectedStopIds") ? "affectedStopIds-error" : undefined}
        >
          <legend>Affected stops</legend>
          {stopChoices.length === 0 && <span className="field__hint">Choose the {ofTrip ? "trip" : "line"} first.</span>}
          {stopChoices.map((stop) => (
            <label key={stop.stopId}>
              <input
                type="checkbox"
                name="affectedStopIds"
                value={stop.stopId}
                checked={values.affectedStopIds.includes(stop.stopId)}
                onChange={(event) =>
                  set({
                    affectedStopIds: event.target.checked
                      ? [...values.affectedStopIds, stop.stopId]
                      : values.affectedStopIds.filter((id) => id !== stop.stopId),
                  })
                }
              />
              {stop.name}
            </label>
          ))}
          {error("affectedStopIds") && (
            <span id="affectedStopIds-error" className="field__error">
              {error("affectedStopIds")}
            </span>
          )}
        </fieldset>
      )}

      {field(
        "notice",
        "Notice",
        <textarea
          {...aria("notice")}
          rows={3}
          maxLength={MAX_NOTICE}
          value={values.notice}
          onChange={(event) => set({ notice: event.target.value })}
        />,
        type === "DIVERSION" ? "Required. Passengers see this text." : "Optional. Passengers see this text.",
      )}

      <button type="submit" className="btn btn--primary btn--block" disabled={pending} aria-busy={pending}>
        {pending && <span className="btn__spinner" aria-hidden="true" />}
        Record disruption
      </button>
    </form>
  );
}

function Message({ state, others }: { state: CreateState; others: string[] }) {
  switch (state.outcome) {
    case "created":
      return <p role="status" className="notice notice--success">The disruption was recorded.</p>;
    case "repeated":
      return (
        <p role="status" className="notice notice--success">
          This disruption had already been recorded; it was not recorded twice.
        </p>
      );
    case "invalid":
      return <p role="alert" className="notice notice--error">{["Some values are wrong. Nothing was recorded.", ...others].join(" ")}</p>;
    case "reused":
      return (
        <p role="alert" className="notice notice--error">
          Your earlier version was recorded, and this one is different, so it was not. Check the list: close the earlier
          one if it is wrong. Recording again adds this version.
        </p>
      );
    case "forbidden":
      return <p role="alert" className="notice notice--error">Your profile may not record disruptions. Nothing was recorded.</p>;
    case "unknown":
      return (
        <p role="alert" className="notice notice--error">
          <span>
            There was no answer: it may or may not have been recorded. Record again without changes: it is never recorded
            twice. If this repeats, your session may have ended:{" "}
            <a href="/login" target="_blank" rel="noreferrer">
              sign in in another tab
            </a>{" "}
            and record again here.
          </span>
        </p>
      );
    default:
      return null;
  }
}
