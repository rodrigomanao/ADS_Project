"use client";

import { unstable_rethrow } from "next/navigation";
import gsap from "gsap";
import {
  startTransition,
  useActionState,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import type { TripChoice, TripChoices } from "../../api/staff/trips/route";
import type { DisruptionScope, DisruptionType } from "../../../lib/disruptions-api";
import { lisbonNow } from "../../../lib/service-day";
import DatePicker from "../../ui/DatePicker";
import { MinusIcon, PlusIcon } from "../../ui/icons";
import { Segmented } from "../../ui/Segmented";
import TimeField from "../../ui/TimeField";
import { useBloom } from "../../ui/useBloom";
import { recordAction } from "./actions";
import { initialCreateState, type CreateState } from "./state";

export type FormLine = { lineId: string; designation: string; colour?: string; stops: { stopId: string; name: string }[] };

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

const TYPES: { value: DisruptionType; label: string; caption: string; icon: ReactNode }[] = [
  {
    value: "DELAY",
    label: "Delay",
    caption: "Trips run late",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.5V12l3 2" />
      </svg>
    ),
  },
  {
    value: "CANCELLATION",
    label: "Cancellation",
    caption: "Trips do not run",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" />
        <path d="m9 9 6 6M15 9l-6 6" />
      </svg>
    ),
  },
  {
    value: "DIVERSION",
    label: "Diversion",
    caption: "Some stops skipped",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 19V9a4 4 0 0 1 4-4h8" />
        <path d="m14 2 3 3-3 3" />
        <circle cx="5" cy="19" r="1.5" />
      </svg>
    ),
  },
  {
    value: "STOP",
    label: "Stop not served",
    caption: "A stop is closed",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="5" />
        <path d="M4 20 20 4" />
      </svg>
    ),
  },
];
const COLOURS = ["var(--line-red)", "var(--line-blue)", "var(--line-green)"];
/** Quick ends of a period, in hours after its start. */
const DURATIONS = [1, 2, 4, 8];
const SCOPES: { value: DisruptionScope; label: string }[] = [
  { value: "LINE", label: "Line" },
  { value: "TRIP", label: "Trip" },
];
const MAX_NOTICE = 500;

/** Fields whose errors are shown next to them; the others go to the message at the top. */
const SHOWN = ["lineId", "serviceDate", "tripId", "stopId", "periodStart", "periodEnd", "delayMinutes", "affectedStopIds", "notice"];

/** "YYYY-MM-DDTHH:MM" moved by some minutes (dates handled at UTC midnight, so no time zone moves a day). */
export function addMinutes(local: string, minutes: number): string {
  const moved = new Date(Date.parse(`${local}:00Z`) + minutes * 60_000);
  return moved.toISOString().slice(0, 16);
}

/** The period offered at first: from the next quarter of an hour today, for two hours (Lisbon time). */
function defaultPeriod(today: string): { periodStart: string; periodEnd: string } {
  const now = lisbonNow();
  const minutes = now.date === today ? Math.ceil((now.minutes + 1) / 15) * 15 : 8 * 60;
  const start = addMinutes(`${today}T00:00`, minutes);
  return { periodStart: start, periodEnd: addMinutes(start, 120) };
}

function emptyValues(today: string): Values {
  return {
    lineId: "",
    serviceDate: today,
    tripId: "",
    stopId: "",
    ...defaultPeriod(today),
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

  const typesBox = useRef<HTMLDivElement>(null);
  const linesBox = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const lastHeight = useRef<number | null>(null);
  useBloom(typesBox, type);
  useBloom(linesBox, values.lineId);

  // When the type or scope changes the fields below follow: the form eases to its new height and the new fields
  // settle in (GSAP); nothing moves with reduced motion.
  const view = `${type}-${chosenScope}`;
  useLayoutEffect(() => {
    const element = body.current;
    if (!element) return;
    element.style.height = "";
    const to = element.offsetHeight;
    const from = lastHeight.current;
    lastHeight.current = to;
    const reduce = typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (from === null || from === to || reduce) return;
    const timeline = gsap.timeline();
    timeline.fromTo(element, { height: from }, { height: to, duration: 0.45, ease: "power3.out", clearProps: "height" });
    timeline.fromTo(
      element.children,
      { opacity: 0, y: 8 },
      { opacity: 1, y: 0, duration: 0.35, ease: "power3.out", stagger: 0.03, clearProps: "opacity,transform" },
      0.05,
    );
    return () => {
      timeline.kill();
    };
  }, [view]);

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
  const errorText = (name: string) =>
    error(name) && (
      <span id={`${name}-error`} className="field__error">
        {error(name)}
      </span>
    );
  const startDate = values.periodStart.slice(0, 10);
  const startTime = values.periodStart.slice(11, 16);
  const endDate = values.periodEnd.slice(0, 10);
  const endTime = values.periodEnd.slice(11, 16);
  const duration =
    values.periodStart && values.periodEnd ? (Date.parse(`${values.periodEnd}:00Z`) - Date.parse(`${values.periodStart}:00Z`)) / 60_000 : null;
  const delay = Number(values.delayMinutes);

  return (
    <form className="form disruption-form" onSubmit={onSubmit} noValidate data-request-id={requestId} aria-label="Record a disruption">
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="scope" value={scope} />
      <Message state={state} others={otherErrors.map(([, message]) => message)} />

      <div ref={typesBox} className="type-tiles" role="group" aria-label="Type">
        {TYPES.map((item) => (
          <button
            key={item.value}
            type="button"
            className={`type-tile${item.value === type ? " is-chosen" : ""}`}
            data-type={item.value}
            data-bloom={item.value}
            aria-label={item.label}
            aria-pressed={item.value === type}
            onClick={() => setType(item.value)}
          >
            <span className="bloom" aria-hidden="true">
              <span className="bloom__dot" />
            </span>
            <span className="type-tile__icon">{item.icon}</span>
            <span className="type-tile__label">{item.label}</span>
            <span className="type-tile__caption">{item.caption}</span>
          </button>
        ))}
      </div>

      <div ref={body} className="disruption-form__body">
        {type !== "STOP" && (
          <div className="disruption-form__scope">
            <span className="disruption-form__label" aria-hidden="true">
              Applies to
            </span>
            <Segmented
              label="Applies to"
              options={SCOPES}
              value={chosenScope}
              onChange={(value) => {
                setScope(value as DisruptionScope);
                set({ affectedStopIds: [] });
              }}
            />
          </div>
        )}

        {scope !== "STOP" && (
          <div className="field">
            <span id="lineId-label" className="disruption-form__label">
              Line
            </span>
            <div
              ref={linesBox}
              className="board-lines disruption-form__lines"
              role="radiogroup"
              aria-labelledby="lineId-label"
              aria-invalid={error("lineId") ? true : undefined}
              aria-describedby={error("lineId") ? "lineId-error" : undefined}
            >
              {lines.map((item, index) => (
                <label
                  key={item.lineId}
                  className={`board-line${item.lineId === values.lineId ? " is-chosen" : ""}`}
                  data-bloom={item.lineId}
                  style={{ "--line": item.colour ?? COLOURS[index] ?? "var(--ink)" } as CSSProperties}
                >
                  <span className="bloom" aria-hidden="true">
                    <span className="bloom__dot" />
                  </span>
                  <input
                    type="radio"
                    name="lineId"
                    className="visually-hidden"
                    value={item.lineId}
                    checked={item.lineId === values.lineId}
                    onChange={() => set({ lineId: item.lineId, tripId: "", affectedStopIds: [] })}
                  />
                  <span className="board-line__mark" aria-hidden="true" />
                  <span className="board-line__name">{item.designation}</span>
                </label>
              ))}
            </div>
            {errorText("lineId")}
          </div>
        )}

        {ofTrip && (
          <div className="disruption-form__trip">
            <div className="field">
              <input type="hidden" name="serviceDate" value={values.serviceDate} />
              <DatePicker
                label="Service day"
                value={values.serviceDate}
                today={today}
                shortcuts={[
                  { label: "Today", days: 0 },
                  { label: "Tomorrow", days: 1 },
                ]}
                invalid={Boolean(error("serviceDate"))}
                describedBy={error("serviceDate") ? "serviceDate-error" : "serviceDate-hint"}
                onChange={(serviceDate) => set({ serviceDate, tripId: "", affectedStopIds: [] })}
              />
              <span id="serviceDate-hint" className="field__hint">
                A trip after midnight belongs to the day on which it started.
              </span>
              {errorText("serviceDate")}
            </div>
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
          </div>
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
          <section className="period-card" aria-labelledby="period-title">
            <input type="hidden" name="periodStart" value={startDate && startTime ? values.periodStart : ""} />
            <input type="hidden" name="periodEnd" value={endDate && endTime ? values.periodEnd : ""} />
            <div className="period-card__head">
              <span id="period-title" className="disruption-form__label">
                When
              </span>
              {duration !== null && duration > 0 && (
                <span className="period-card__duration">
                  {duration >= 60 ? `${Math.floor(duration / 60)} h${duration % 60 ? ` ${duration % 60} min` : ""}` : `${duration} min`}
                </span>
              )}
            </div>
            <div className="period-card__row">
              <span className="period-card__dot" aria-hidden="true" />
              <div className="period-card__fields">
                <DatePicker
                  label="Start day"
                  value={startDate}
                  today={today}
                  shortcuts={[
                    { label: "Today", days: 0 },
                    { label: "Tomorrow", days: 1 },
                  ]}
                  onChange={(day) => set({ periodStart: `${day}T${startTime || "08:00"}` })}
                />
                <div className="period-card__time">
                  <span className="date-picker__label" aria-hidden="true">
                    Start
                  </span>
                  <TimeField
                    label="Start time"
                    value={startTime}
                    invalid={Boolean(error("periodStart"))}
                    describedBy={error("periodStart") ? "periodStart-error" : undefined}
                    onChange={(time) => set({ periodStart: `${startDate || today}T${time}` })}
                  />
                </div>
              </div>
              {errorText("periodStart")}
            </div>
            <div className="period-card__row">
              <span className="period-card__dot period-card__dot--end" aria-hidden="true" />
              <div className="period-card__fields">
                <DatePicker
                  label="End day"
                  value={endDate}
                  today={today}
                  shortcuts={[
                    { label: "Today", days: 0 },
                    { label: "Tomorrow", days: 1 },
                  ]}
                  onChange={(day) => set({ periodEnd: `${day}T${endTime || "23:00"}` })}
                />
                <div className="period-card__time">
                  <span className="date-picker__label" aria-hidden="true">
                    End
                  </span>
                  <TimeField
                    label="End time"
                    value={endTime}
                    invalid={Boolean(error("periodEnd"))}
                    describedBy={error("periodEnd") ? "periodEnd-error" : "periodEnd-hint"}
                    onChange={(time) => set({ periodEnd: `${endDate || today}T${time}` })}
                  />
                </div>
              </div>
              {errorText("periodEnd")}
            </div>
            <div className="period-card__quick" role="group" aria-label="End after">
              {DURATIONS.map((hours) => (
                <button
                  key={hours}
                  type="button"
                  className="period-card__chip"
                  aria-pressed={duration === hours * 60}
                  disabled={!values.periodStart}
                  onClick={() => set({ periodEnd: addMinutes(values.periodStart, hours * 60) })}
                >
                  {hours} h
                </button>
              ))}
            </div>
            <span id="periodEnd-hint" className="field__hint">
              Lisbon time; the end is not included.
            </span>
          </section>
        )}

        {type === "DELAY" && (
          <div className="field">
            <label htmlFor="delayMinutes">Delay (minutes)</label>
            <div className="delay-stepper">
              <button
                type="button"
                className="time-field__step"
                aria-label="5 minutes less"
                disabled={!(delay > 5)}
                onClick={() => set({ delayMinutes: String(Math.max(1, (Number.isFinite(delay) ? delay : 0) - 5)) })}
              >
                <MinusIcon />
              </button>
              <input
                {...aria("delayMinutes")}
                className="delay-stepper__input"
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={values.delayMinutes}
                onChange={(event) => set({ delayMinutes: event.target.value })}
              />
              <span className="delay-stepper__unit" aria-hidden="true">
                min
              </span>
              <button
                type="button"
                className="time-field__step"
                aria-label="5 minutes more"
                disabled={delay >= 180}
                onClick={() => set({ delayMinutes: String(Math.min(180, (Number.isFinite(delay) ? delay : 0) + 5)) })}
              >
                <PlusIcon />
              </button>
            </div>
            <span className="field__hint">1 to 180.</span>
            {errorText("delayMinutes")}
          </div>
        )}

        {type === "DIVERSION" && (
          <fieldset
            className="field disruption-form__stops"
            role="group"
            aria-describedby={error("affectedStopIds") ? "affectedStopIds-error" : undefined}
          >
            <legend>Affected stops</legend>
            {stopChoices.length === 0 && <span className="field__hint">Choose the {ofTrip ? "trip" : "line"} first.</span>}
            <div className="stop-chips">
              {stopChoices.map((stop) => (
                <label key={stop.stopId} className="stop-chip">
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
                  <span>{stop.name}</span>
                </label>
              ))}
            </div>
            {errorText("affectedStopIds")}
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
          `${type === "DIVERSION" ? "Required." : "Optional."} Passengers see this text. ${values.notice.length}/${MAX_NOTICE}`,
        )}
      </div>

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
