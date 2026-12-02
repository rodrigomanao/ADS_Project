import type { OccupancyLevel } from "../../lib/ticketing-api";

const TEXT: Record<OccupancyLevel, string> = { LOW: "Low", MEDIUM: "Medium", HIGH: "High" };

/**
 * How full a trip is, for passengers (feature 008, FR-011): a dot and a word, never a number. Shows nothing
 * when the level is unknown (FR-012).
 */
export function OccupancyTag({ level }: { level?: OccupancyLevel }) {
  if (!level) return null;
  return (
    <span className="occupancy-tag" data-level={level} title={`${TEXT[level]} occupancy`}>
      <span className="visually-hidden">{TEXT[level]} occupancy</span>
      <span aria-hidden="true">{TEXT[level]}</span>
    </span>
  );
}
