import type { Metadata } from "next";
import Link from "next/link";
import PageIntro from "../../ui/PageIntro";
import { loadMaintainedNetwork } from "../maintenance-data";
import { StopSequenceForm } from "./StopSequenceForm";

export const dynamic = "force-dynamic";

/**
 * For now staff try stop changes on the page only, without saving them (2026-12-03, @hramos08). Set to `false` to
 * save changes in `core` again.
 */
const TRIAL_ONLY = true;

export const metadata: Metadata = {
  title: "Network maintenance — MetroIsJustABus",
};

/**
 * Staff maintenance of each direction's ordered stops (feature 003, US3; RF-18). Access by profile: `proxy.ts`
 * for the page, `core` for the change (Q-05).
 */
export default async function StaffNetworkPage() {
  const lines = await loadMaintainedNetwork();
  return (
    <>
      <PageIntro title="Network">The ordered stops of each line direction, as passengers see them.</PageIntro>
      <p className="occupancy-back enter" style={{ ["--i" as string]: 1 }}>
        <Link href="/staff">Staff area</Link> · <Link href="/staff/timetables">Timetables</Link>
      </p>
      {lines && lines.length > 0 ? (
        <StopSequenceForm lines={lines} trial={TRIAL_ONLY} />
      ) : (
        <p className="glass glass--card occupancy-empty" role="alert">
          The network is temporarily unavailable. Try again in a moment.
        </p>
      )}
    </>
  );
}
