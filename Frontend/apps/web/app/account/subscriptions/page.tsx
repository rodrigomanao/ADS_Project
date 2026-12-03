import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLineStops } from "../../../lib/core-api";
import { getPreferences, listSubscriptions } from "../../../lib/notifications-api";
import { EXPIRED_SESSION_PATH, SESSION_COOKIE, readSession } from "../../../lib/session";
import { cachedLines } from "../../../lib/timetable-cache";
import PageIntro from "../../ui/PageIntro";
import { CancelForm } from "./CancelForm";
import { FollowPanel, type FollowLine } from "./FollowForm";
import { PreferenceForm } from "./PreferenceForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "What I follow — MetroIsJustABus",
};

const KIND_TEXT = { LINE: "Line", STOP: "Stop", TRIP: "Trip" } as const;
/** The colours of the lines on the map, in the same order. */
const COLOURS = ["var(--line-red)", "var(--line-blue)", "var(--line-green)"];

/** Lines with their directions and stops, or `null` when the network cannot be read. */
async function followLines(): Promise<FollowLine[] | null> {
  const lines = await cachedLines();
  if (lines.kind !== "success") return null;
  const found = await Promise.all(
    lines.data.map(async ({ lineId, designation, directions }, index): Promise<FollowLine | null> => {
      const answers = await Promise.all(directions.map(({ directionId }) => getLineStops(lineId, directionId)));
      const stops = new Map<string, { stopId: string; name: string }>();
      for (const answer of answers) {
        if (answer.kind !== "success") return null;
        for (const stop of answer.data.stops) stops.set(stop.stopId, stop);
      }
      return {
        lineId,
        designation,
        colour: COLOURS[index],
        directions: directions.map((item) => ({
          directionId: item.directionId,
          name: `${item.originLabel} → ${item.destinationLabel}`,
        })),
        stops: [...stops.values()],
      };
    }),
  );
  return found.includes(null) ? null : (found as FollowLine[]);
}

/**
 * What the passenger follows and which changes they want to hear about (feature 009, US1; RF-16). Guarded by
 * `proxy.ts`; `notification` checks every operation. Works without `core`, except to follow something new (FR-021).
 */
export default async function SubscriptionsPage() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !readSession(token)) redirect(EXPIRED_SESSION_PATH);
  const [subscriptions, preferences, lines] = await Promise.all([listSubscriptions(token), getPreferences(token), followLines()]);
  if (subscriptions.kind === "unauthenticated" || preferences.kind === "unauthenticated") redirect(EXPIRED_SESSION_PATH);

  return (
    <>
      <PageIntro title="What I follow">Choose lines, stops and trips, and which changes you want to hear about.</PageIntro>
      <p className="occupancy-back enter" style={{ "--i": 1 } as CSSProperties}>
        <Link href="/account">My account</Link>
      </p>
      <div className="follows">
        <div className="follows__column">
          <section
            className="glass glass--card follows__panel enter"
            style={{ "--i": 2 } as CSSProperties}
            aria-labelledby="follows-title"
          >
            <h2 id="follows-title">What you follow</h2>
            {subscriptions.kind !== "success" ? (
              <p role="alert" className="notice notice--error">
                What you follow is temporarily unavailable. Try again in a moment.
              </p>
            ) : subscriptions.data.length === 0 ? (
              <p className="follows__empty">You do not follow anything yet.</p>
            ) : (
              <ul className="follows__list" aria-label="What you follow">
                {subscriptions.data.map(({ kind, targetId, label }) => (
                  <li key={`${kind} ${targetId}`} className="follow" data-kind={kind}>
                    <span className="follow__text">
                      <span className="follow__kind">{KIND_TEXT[kind]}</span>
                      <span className="follow__label">{label}</span>
                    </span>
                    <CancelForm kind={kind} targetId={targetId} label={label} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section
            className="glass glass--card follows__panel enter"
            style={{ "--i": 3 } as CSSProperties}
            aria-labelledby="preferences-title"
          >
            <h2 id="preferences-title">Notify me about</h2>
            {preferences.kind !== "success" ? (
              <p role="alert" className="notice notice--error">
                Your choices are temporarily unavailable. Try again in a moment.
              </p>
            ) : (
              <div className="follows__preferences">
                {preferences.data.map(({ changeType, enabled }) => (
                  <PreferenceForm key={changeType} changeType={changeType} enabled={enabled} />
                ))}
              </div>
            )}
          </section>
        </div>

        <section
          className="glass glass--card follows__panel enter"
          style={{ "--i": 3 } as CSSProperties}
          aria-labelledby="follow-title"
        >
          <h2 id="follow-title">Follow something new</h2>
          <FollowPanel lines={lines} />
        </section>
      </div>
    </>
  );
}
