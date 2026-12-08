import {
  getLineStops,
  getLineTimetable,
  getLines,
  type CoreResult,
  type DirectionalLineStops,
  type NetworkLine,
  type ServiceDayType,
  type TimetableData,
} from "./core-api";

/**
 * Timetables change rarely (a migration, or a staff version that starts on a later service day, Q-06), so the web
 * keeps what `core` answered for a few minutes instead of asking again for every visitor and every minute of the
 * stop card. A staff stop-sequence change clears this cache (feature 003, T022).
 */
const TTL_MS = 10 * 60 * 1000;
const cache = new Map<string, { until: number; value: Promise<CoreResult<unknown>> }>();

function remembered<T>(key: string, load: () => Promise<CoreResult<T>>): Promise<CoreResult<T>> {
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.value as Promise<CoreResult<T>>;
  const value = load().then((result) => {
    if (result.kind !== "success") cache.delete(key);
    return result;
  });
  cache.set(key, { until: Date.now() + TTL_MS, value });
  return value;
}

export const cachedLines = (): Promise<CoreResult<NetworkLine[]>> => remembered("lines", getLines);

export const cachedLineStops = (lineId: string, directionId: string): Promise<CoreResult<DirectionalLineStops>> =>
  remembered(`stops|${lineId}|${directionId}`, () => getLineStops(lineId, directionId));

export const cachedTimetable = (
  lineId: string,
  directionId: string,
  serviceDay: ServiceDayType,
): Promise<CoreResult<TimetableData>> =>
  remembered(`timetable|${lineId}|${directionId}|${serviceDay}`, () => getLineTimetable(lineId, directionId, serviceDay));

/** For tests. */
export function clearTimetableCache() {
  cache.clear();
}
