import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { getLineStops } from "../../../lib/core-api";
import { listDisruptions, type Disruption } from "../../../lib/disruptions-api";
import { NETWORK_TIME_ZONE, lisbonNow } from "../../../lib/service-day";
import { cachedLines } from "../../../lib/timetable-cache";
import PageIntro from "../../ui/PageIntro";
import { CloseForm } from "./CloseForm";
import { DisruptionForm, type FormLine } from "./DisruptionForm";
import { RecordedList } from "./RecordedList";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Disruptions — MetroIsJustABus",
};

const COLOURS = ["var(--line-red)", "var(--line-blue)", "var(--line-green)"];

const TYPE_TEXT = { DELAY: "Delay", CANCELLATION: "Cancellation", DIVERSION: "Diversion", STOP: "Stop not served" } as const;
const STATE_TEXT = { UPCOMING: "Upcoming", ACTIVE: "Active", ENDED: "Ended", CLOSED: "Closed" } as const;

const TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: NETWORK_TIME_ZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function lisbon(instant: string): string {
  return TIME.format(new Date(instant));
}

/** Lines with the stops of both directions, or `null` when the network cannot be read. */
async function formLines(): Promise<FormLine[] | null> {
  const lines = await cachedLines();
  if (lines.kind !== "success") return null;
  const found = await Promise.all(
    lines.data.map(async ({ lineId, designation, directions }) => {
      const answers = await Promise.all(directions.map(({ directionId }) => getLineStops(lineId, directionId)));
      const stops = new Map<string, { stopId: string; name: string }>();
      for (const answer of answers) {
        if (answer.kind !== "success") return null;
        for (const stop of answer.data.stops) stops.set(stop.stopId, stop);
      }
      return { lineId, designation, stops: [...stops.values()] };
    }),
  );
  if (found.some((line) => line === null)) return null;
  // The colours of the lines on the map, in the same order (line 1 red, line 2 blue, line 3 green).
  return (found as FormLine[]).map((line, index) => ({ ...line, colour: COLOURS[index] }));
}

/**
 * Staff record, close and consult disruptions (feature 004, US1; RF-05, RF-06, RF-19). Access by profile:
 * `proxy.ts` for the page, `core` for every operation (FR-011).
 */
export default async function DisruptionsPage() {
  const [lines, list] = await Promise.all([formLines(), listDisruptions()]);
  const lineName = (id: string) => lines?.find((line) => line.lineId === id)?.designation ?? id;
  const stopName = (id: string) =>
    lines?.flatMap((line) => line.stops).find((stop) => stop.stopId === id)?.name ?? id;

  const target = (item: Disruption): string => {
    if (item.scope === "STOP") return stopName(item.stopId ?? "");
    const line = lineName(item.lineId ?? "");
    return item.scope === "LINE" ? line : `${line}, trip ${item.tripId} of service day ${item.serviceDate}`;
  };

  return (
    <>
      <PageIntro title="Disruptions">Record delays, cancellations, diversions and stops not served, and close them.</PageIntro>
      <p className="occupancy-back enter" style={{ ["--i" as string]: 1 }}>
        <Link href="/staff">Staff area</Link>
      </p>
      <div className="disruptions">
        <section className="glass glass--card disruptions__panel enter" style={{ ["--i" as string]: 2 }} aria-labelledby="record-title">
          <h2 id="record-title">Record a disruption</h2>
          {lines === null || lines.length === 0 ? (
            <p role="status">Lines and stops are temporarily unavailable. Try again in a moment.</p>
          ) : (
            <DisruptionForm lines={lines} today={lisbonNow().date} requestId={randomUUID()} />
          )}
        </section>

        <section className="disruptions__side enter" style={{ ["--i" as string]: 3 }} aria-labelledby="list-title">
          <div className="disruptions__side-head">
            <h2 id="list-title">Recorded</h2>
            {list.kind === "success" && list.disruptions.length > 0 && (
              <span className="disruptions__count">
                {list.disruptions.filter((item) => item.state === "ACTIVE").length} active ·{" "}
                {list.disruptions.filter((item) => item.state === "UPCOMING").length} upcoming
              </span>
            )}
          </div>
          {list.kind === "forbidden" && <p role="alert">Your profile may not consult the recorded disruptions.</p>}
          {list.kind === "unavailable" && (
            <p role="alert">The recorded disruptions are temporarily unavailable. Try again in a moment.</p>
          )}
          {list.kind === "success" && list.disruptions.length === 0 && (
            <p className="glass glass--card disruptions__empty">No disruptions recorded.</p>
          )}
          {list.kind === "success" && list.disruptions.length > 0 && (
            <RecordedList ids={list.disruptions.map((item) => item.disruptionId)}>
              {list.disruptions.map((item) => {
                const what = `${TYPE_TEXT[item.type]}, ${target(item)}`;
                return (
                  <li
                    key={item.disruptionId}
                    data-id={item.disruptionId}
                    className="glass glass--card disruption"
                    data-state={item.state}
                    data-type={item.type}
                    aria-label={what}
                  >
                    <div className="disruption__head">
                      <h3 className="disruption__type">{TYPE_TEXT[item.type]}</h3>
                      <span className="disruption__state">{STATE_TEXT[item.state]}</span>
                    </div>
                    <p className="disruption__target">{target(item)}</p>
                    <p className="disruption__period">
                      From {lisbon(item.periodStart)} to {lisbon(item.periodEnd)}
                      {item.delayMinutes !== null && ` · ${item.delayMinutes} ${item.delayMinutes === 1 ? "minute" : "minutes"}`}
                    </p>
                    {item.affectedStopIds.length > 0 && (
                      <p className="disruption__stops">Affected stops: {item.affectedStopIds.map(stopName).join(", ")}</p>
                    )}
                    {item.notice && <p className="disruption__notice">{item.notice}</p>}
                    <p className="disruption__record">
                      Recorded by {item.createdBy} on {lisbon(item.createdAt)}
                      {item.closedBy && item.closedAt && `. Closed by ${item.closedBy} on ${lisbon(item.closedAt)}`}
                    </p>
                    <CloseForm disruptionId={item.disruptionId} what={what} open={item.state === "UPCOMING" || item.state === "ACTIVE"} />
                  </li>
                );
              })}
            </RecordedList>
          )}
        </section>
      </div>
    </>
  );
}
