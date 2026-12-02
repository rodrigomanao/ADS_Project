import type { Metadata } from "next";
import Link from "next/link";
import { lisbonNow } from "../../../lib/service-day";
import { cachedLines } from "../../../lib/timetable-cache";
import PageIntro from "../../ui/PageIntro";
import { OccupancyBoard, type BoardLine } from "./OccupancyBoard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Occupancy — MetroIsJustABus",
};

const COLOURS = ["var(--line-red)", "var(--line-blue)", "var(--line-green)"];

/**
 * Occupancy of every scheduled trip for staff (feature 008, US2; RF-13, RF-14): pick a line, a direction and a
 * day; the board lists the trips in departure order with boardings, capacity and level, refreshed every
 * 3 seconds. Access by profile: `proxy.ts` for the page, `ticketing` for the data (FR-007, FR-010).
 */
export default async function StaffOccupancyPage() {
  const lines = await cachedLines();
  const board: BoardLine[] =
    lines.kind === "success"
      ? lines.data
          .filter((line) => line.directions.length > 0)
          .map((line, index) => ({
            lineId: line.lineId,
            designation: line.designation,
            colour: COLOURS[index] ?? "var(--ink)",
            directions: line.directions.map((direction) => ({
              directionId: direction.directionId,
              label: `To ${direction.destinationLabel}`,
            })),
          }))
      : [];

  return (
    <>
      <PageIntro title="Occupancy">Boardings on each scheduled trip, counted from successful ticket validations.</PageIntro>
      <p className="occupancy-back enter" style={{ ["--i" as string]: 1 }}>
        <Link href="/staff">Staff area</Link>
      </p>
      {board.length === 0 ? (
        <p className="glass glass--card occupancy-empty" role="status">
          Lines and timetables are temporarily unavailable. Try again in a moment.
        </p>
      ) : (
        <OccupancyBoard lines={board} today={lisbonNow().date} />
      )}
    </>
  );
}
