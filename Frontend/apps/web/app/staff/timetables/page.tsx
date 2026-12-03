import type { Metadata } from "next";
import Link from "next/link";
import { lisbonNow } from "../../../lib/service-day";
import { nextDay } from "../../../lib/staff-maintenance";
import PageIntro from "../../ui/PageIntro";
import { loadMaintainedNetwork } from "../maintenance-data";
import { TimetableForm } from "./TimetableForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Timetable maintenance — MetroIsJustABus",
};

/**
 * Staff maintenance of timetables (feature 003, US3; RF-18, Q-06): each save is a new version that starts on a
 * later service day. Access by profile: `proxy.ts` for the page, `core` for the change (Q-05).
 */
export default async function StaffTimetablesPage() {
  const lines = await loadMaintainedNetwork();
  const today = lisbonNow().date;
  return (
    <>
      <PageIntro title="Timetables">New timetable versions for each line, direction and service day.</PageIntro>
      <p className="occupancy-back enter" style={{ ["--i" as string]: 1 }}>
        <Link href="/staff">Staff area</Link> · <Link href="/staff/network">Network</Link>
      </p>
      {lines && lines.length > 0 ? (
        <TimetableForm lines={lines} firstAllowedDate={nextDay(today)} />
      ) : (
        <p className="glass glass--card occupancy-empty" role="alert">
          Lines and timetables are temporarily unavailable. Try again in a moment.
        </p>
      )}
    </>
  );
}
