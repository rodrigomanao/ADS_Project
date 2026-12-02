import { getLineStops, getLines, type LineStop } from "../../lib/core-api";

export type MaintainedDirection = { directionId: string; label: string; stops: LineStop[] };
export type MaintainedLine = { lineId: string; designation: string; directions: MaintainedDirection[] };

/**
 * Every line with its directions and their current stop sequence, read fresh from `core` (not the passenger
 * cache), for the staff maintenance pages (feature 003, T022). `null` when `core` cannot answer.
 */
export async function loadMaintainedNetwork(): Promise<MaintainedLine[] | null> {
  const lines = await getLines();
  if (lines.kind !== "success") return null;
  const withStops = await Promise.all(
    lines.data.map(async (line) => {
      const directions = await Promise.all(
        line.directions.map(async (direction) => {
          const stops = await getLineStops(line.lineId, direction.directionId);
          return stops.kind === "success"
            ? {
                directionId: direction.directionId,
                label: `${direction.originLabel} → ${direction.destinationLabel}`,
                stops: stops.data.stops,
              }
            : null;
        }),
      );
      return directions.includes(null)
        ? null
        : { lineId: line.lineId, designation: line.designation, directions: directions as MaintainedDirection[] };
    }),
  );
  return withStops.includes(null) ? null : (withStops as MaintainedLine[]).filter((line) => line.directions.length > 0);
}
