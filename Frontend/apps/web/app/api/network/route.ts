import { NextResponse } from "next/server";
import { getLineStops, getLines } from "../../../lib/core-api";

export const dynamic = "force-dynamic";

/**
 * The network for the home page map (feature 001): every line from `core` with its ordered stops, in one
 * answer for the browser. Public, like the `core` operations it calls (`GET /api/v1/lines`,
 * `GET /api/v1/lines/{id}/stops`). The order of lines and stops is kept as `core` returns it.
 *
 * 200 `{ lines: [{ lineId, designation, stops: [{ stopId, name }] }] }`; 503 when `core` is unavailable or
 * slow (timeout in `core-api.ts`); 502 when `core` answers something unexpected.
 */
export async function GET() {
  const lines = await getLines();
  if (lines.kind !== "success") {
    return NextResponse.json({ message: "Line information is temporarily unavailable." }, { status: lines.kind === "unavailable" ? 503 : 502 });
  }

  const stops = await Promise.all(lines.data.map((line) => getLineStops(line.lineId)));
  const failed = stops.find((result) => result.kind !== "success");
  if (failed) {
    return NextResponse.json({ message: "Stop information is temporarily unavailable." }, { status: failed.kind === "unavailable" ? 503 : 502 });
  }

  return NextResponse.json(
    {
      lines: lines.data.map((line, index) => {
        const result = stops[index];
        return { ...line, stops: result.kind === "success" ? result.data.stops : [] };
      }),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
