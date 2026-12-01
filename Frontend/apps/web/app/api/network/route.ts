import { NextResponse } from "next/server";
import { getLineStops, getLineStopsWithoutDirection, getLines } from "../../../lib/core-api";

export const dynamic = "force-dynamic";

/**
 * The network for the home page map (feature 001): every line from `core` with its direction-specific
 * ordered stops, in one answer for the browser. The first published direction is used for map placement;
 * all directions are retained for passenger selection. A line without directions (none are seeded until
 * 003 T009) is placed with its whole-line stops from the v1 operation, so the map keeps its stops.
 *
 * 200 `{ lines: [{ lineId, designation, stops: [{ stopId, name }] }] }`; 503 when `core` is unavailable or
 * slow (timeout in `core-api.ts`); 502 when `core` answers something unexpected.
 */
export async function GET() {
  const lines = await getLines();
  if (lines.kind !== "success") {
    return NextResponse.json({ message: "Line information is temporarily unavailable." }, { status: lines.kind === "unavailable" ? 503 : 502 });
  }

  const [directions, wholeLines] = await Promise.all([
    Promise.all(
      lines.data.map((line) =>
        Promise.all(line.directions.map((direction) => getLineStops(line.lineId, direction.directionId))),
      ),
    ),
    Promise.all(
      lines.data.map((line) => (line.directions.length === 0 ? getLineStopsWithoutDirection(line.lineId) : null)),
    ),
  ]);
  const failed = [...directions.flat(), ...wholeLines].find((result) => result !== null && result.kind !== "success");
  if (failed) {
    return NextResponse.json({ message: "Stop information is temporarily unavailable." }, { status: failed.kind === "unavailable" ? 503 : 502 });
  }

  return NextResponse.json(
    {
      lines: lines.data.map((line, index) => {
        const lineDirections = line.directions.map((direction, directionIndex) => {
          const result = directions[index][directionIndex];
          return {
            ...direction,
            stops: result.kind === "success" ? result.data.stops : [],
          };
        });
        const whole = wholeLines[index];
        const stops = whole?.kind === "success" ? whole.data.stops : (lineDirections[0]?.stops ?? []);
        return { ...line, directions: lineDirections, stops };
      }),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
