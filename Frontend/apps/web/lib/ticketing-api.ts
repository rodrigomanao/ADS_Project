// Server-side access to `ticketing`'s occupancy API (feature 008, contracts/occupancy-api.md). Called only from
// server code; the browser never talks to `ticketing` directly. Every call has a 1.5-second timeout and no
// retry: occupancy is extra information and must never slow down or break a page (FR-012).

export type OccupancyLevel = "LOW" | "MEDIUM" | "HIGH";

/** Boardings of one trip, for staff. */
export type TripCount = { tripId: string; boardings: number; capacity: number; level: OccupancyLevel; updatedAt: string };

export type OccupancyCounts = { serviceDate: string; lineId: string; directionId: string; capacity: number; trips: TripCount[] };

export type TicketingResult<T> =
  | { kind: "success"; data: T }
  | { kind: "unauthenticated" }
  | { kind: "forbidden" }
  | { kind: "unavailable" }
  | { kind: "error" };

export const TICKETING_TIMEOUT_MS = 1500;
/** Most trips one levels request may name (occupancy-api.md §2). */
export const MAX_TRIPS_PER_REQUEST = 50;

const LEVELS: readonly string[] = ["LOW", "MEDIUM", "HIGH"];

function baseUrl(): string {
  // Default: local development, with ticketing started next to core (8080) on port 8081.
  return (process.env.TICKETING_API_URL ?? "http://localhost:8081").replace(/\/+$/, "");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isOccupancyLevel(value: unknown): value is OccupancyLevel {
  return typeof value === "string" && LEVELS.includes(value);
}

function isCounts(value: unknown): value is OccupancyCounts {
  return (
    isRecord(value) &&
    typeof value.capacity === "number" &&
    Array.isArray(value.trips) &&
    value.trips.every(
      (trip) =>
        isRecord(trip) &&
        typeof trip.tripId === "string" &&
        typeof trip.boardings === "number" &&
        typeof trip.capacity === "number" &&
        isOccupancyLevel(trip.level) &&
        typeof trip.updatedAt === "string",
    )
  );
}

async function getJson(path: string, token?: string): Promise<{ status: number; body: unknown } | null> {
  try {
    const response = await fetch(`${baseUrl()}${path}`, {
      headers: token ? { Accept: "application/json", Authorization: `Bearer ${token}` } : { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(TICKETING_TIMEOUT_MS),
    });
    const body: unknown = response.ok ? await response.json() : undefined;
    return { status: response.status, body };
  } catch {
    return null;
  }
}

/** Counts of the trips of a line and direction on a service day, as the signed-in staff member (FR-007). */
export async function getOccupancyCounts(
  token: string,
  serviceDate: string,
  lineId: string,
  directionId: string,
): Promise<TicketingResult<OccupancyCounts>> {
  const query = new URLSearchParams({ serviceDate, lineId, directionId });
  const answer = await getJson(`/api/v1/occupancy/trips?${query}`, token);
  if (!answer || answer.status >= 500) return { kind: "unavailable" };
  if (answer.status === 401) return { kind: "unauthenticated" };
  if (answer.status === 403) return { kind: "forbidden" };
  if (answer.status !== 200 || !isCounts(answer.body)) return { kind: "error" };
  return { kind: "success", data: answer.body };
}

/**
 * The level of each trip on a service day, for passengers (FR-011). Asks in groups of at most 50 trips.
 * Returns `null` when `ticketing` cannot answer, so callers show no level instead of failing (FR-012).
 */
export async function getOccupancyLevels(
  serviceDate: string,
  tripIds: string[],
): Promise<Map<string, OccupancyLevel> | null> {
  const unique = [...new Set(tripIds)];
  if (unique.length === 0) return new Map();
  const groups: string[][] = [];
  for (let i = 0; i < unique.length; i += MAX_TRIPS_PER_REQUEST) groups.push(unique.slice(i, i + MAX_TRIPS_PER_REQUEST));
  const answers = await Promise.all(
    groups.map((group) => {
      const query = new URLSearchParams({ serviceDate });
      group.forEach((tripId) => query.append("tripId", tripId));
      return getJson(`/api/v1/occupancy/levels?${query}`);
    }),
  );
  const levels = new Map<string, OccupancyLevel>();
  for (const answer of answers) {
    if (!answer || answer.status !== 200 || !isRecord(answer.body) || !Array.isArray(answer.body.levels)) return null;
    for (const item of answer.body.levels) {
      if (isRecord(item) && typeof item.tripId === "string" && isOccupancyLevel(item.level)) levels.set(item.tripId, item.level);
    }
  }
  return levels;
}
