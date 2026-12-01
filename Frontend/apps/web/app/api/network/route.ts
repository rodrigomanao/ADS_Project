import { NextResponse } from "next/server";
import { getLineStops, getLines } from "../../../lib/core-api";

export const dynamic = "force-dynamic";

/**
 * The network for the home page map (feature 001): every line from `core` with its direction-specific
 * ordered stops, in one answer for the browser. The first published direction is used for map placement;
 * all directions are retained for passenger selection.
 *
 * 200 `{ lines: [{ lineId, designation, stops: [{ stopId, name }] }] }`; 503 when `core` is unavailable or
 * slow (timeout in `core-api.ts`); 502 when `core` answers something unexpected.
 */
export async function GET() {
  const lines = await getLines();
  if (lines.kind !== "success") {
    return NextResponse.json({ message: "Line information is temporarily unavailable." }, { status: lines.kind === "unavailable" ? 503 : 502 });
  }

  const directions = await Promise.all(
    lines.data.map((line) =>
      Promise.all(line.directions.map((direction) => getLineStops(line.lineId, direction.directionId))),
    ),
  );
  const failed = directions.flat().find((result) => result.kind !== "success");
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
        return { ...line, directions: lineDirections, stops: lineDirections[0]?.stops ?? [] };
      }),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
