import { delayAt, expectedTime, type StopMark, type TripMarks } from "../../lib/disruption-effects";
import { NETWORK_TIME_ZONE } from "../../lib/service-day";

// Marks of disruptions for passengers (feature 004, FR-012 to FR-016, FR-019): always in words, never by colour
// alone. Notices are text.

type OfCall = { marks?: TripMarks; stopId: string };

const UNTIL = new Intl.DateTimeFormat("en-GB", {
  timeZone: NETWORK_TIME_ZONE,
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const days = (offset: number) => (offset > 0 ? ` (+${offset} day${offset === 1 ? "" : "s"})` : "");

/** The expected time of a delayed call, next to the scheduled one. */
export function ExpectedTime({ marks, stopId, time, dayOffset = 0 }: OfCall & { time: string; dayOffset?: number }) {
  const delay = delayAt(marks, stopId);
  if (delay === null) return null;
  const expected = expectedTime(time, dayOffset, delay);
  return (
    <span className="mark mark--delay">
      {" "}
      Expected <time>{expected.time}</time>
      {days(expected.dayOffset)}
    </span>
  );
}

export function Cancelled({ marks }: { marks?: TripMarks }) {
  return marks?.cancelled ? <span className="mark mark--off">Cancelled</span> : null;
}

export function NotServed({ marks, stopId }: OfCall) {
  return marks?.notServedStopIds.includes(stopId) ? <span className="mark mark--off">Not served</span> : null;
}

export function Notices({ notices }: { notices?: string[] }) {
  if (!notices || notices.length === 0) return null;
  return (
    <ul className="mark-notices" aria-label="Service notices">
      {notices.map((notice, n) => (
        <li key={n}>{notice}</li>
      ))}
    </ul>
  );
}

/** A stop of a line that is not served now. */
export function StopNotServed({ mark }: { mark?: StopMark }) {
  if (!mark) return null;
  return (
    <>
      <span className="mark mark--off"> Not served until {UNTIL.format(new Date(mark.until))}</span>
      <Notices notices={mark.notices} />
    </>
  );
}

export function ServiceChangesUnknown() {
  return (
    <p role="status" className="mark-unknown">
      Service changes are temporarily unknown.
    </p>
  );
}
