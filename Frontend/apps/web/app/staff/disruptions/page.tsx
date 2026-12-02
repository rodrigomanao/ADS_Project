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

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Disruptions — MetroIsJustABus",
};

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
  return found.some((line) => line === null) ? null : (found as FormLine[]);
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
        <section className="glass glass--card disruptions__panel" aria-labelledby="record-title">
          <h2 id="record-title">Record a disruption</h2>
          {lines === null || lines.length === 0 ? (
            <p role="status">Lines and stops are temporarily unavailable. Try again in a moment.</p>
          ) : (
            <DisruptionForm lines={lines} today={lisbonNow().date} requestId={randomUUID()} />
          )}
        </section>

        <section className="glass glass--card disruptions__panel" aria-labelledby="list-title">
          <h2 id="list-title">Recorded</h2>
          {list.kind === "forbidden" && <p role="alert">Your profile may not consult the recorded disruptions.</p>}
          {list.kind === "unavailable" && (
            <p role="alert">The recorded disruptions are temporarily unavailable. Try again in a moment.</p>
          )}
          {list.kind === "success" && list.disruptions.length === 0 && <p>No disruptions recorded.</p>}
          {list.kind === "success" && list.disruptions.length > 0 && (
            <ul className="disruptions__list" aria-label="Recorded disruptions">
              {list.disruptions.map((item) => {
                const what = `${TYPE_TEXT[item.type]}, ${target(item)}`;
                return (
                  <li key={item.disruptionId} className="disruption" data-state={item.state} aria-label={what}>
                    <div className="disruption__head">
                      <h3>{TYPE_TEXT[item.type]}</h3>
                      <span className="badge">{STATE_TEXT[item.state]}</span>
                    </div>
                    <p className="disruption__target">{target(item)}</p>
                    <p>
                      From {lisbon(item.periodStart)} to {lisbon(item.periodEnd)}
                      {item.delayMinutes !== null && ` · ${item.delayMinutes} ${item.delayMinutes === 1 ? "minute" : "minutes"}`}
                    </p>
                    {item.affectedStopIds.length > 0 && <p>Affected stops: {item.affectedStopIds.map(stopName).join(", ")}</p>}
                    {item.notice && <p className="disruption__notice">{item.notice}</p>}
                    <p className="disruption__record">
                      Recorded by {item.createdBy} on {lisbon(item.createdAt)}
                      {item.closedBy && item.closedAt && `. Closed by ${item.closedBy} on ${lisbon(item.closedAt)}`}
                    </p>
                    <CloseForm disruptionId={item.disruptionId} what={what} open={item.state === "UPCOMING" || item.state === "ACTIVE"} />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
