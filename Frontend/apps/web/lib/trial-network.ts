import { useSyncExternalStore } from "react";
import type { DataLine } from "../app/ui/network-geometry";
import type { TimetableData } from "./core-api";

/**
 * Trial changes to the network (2026-12-03, @hramos08): staff try stop changes without saving them in `core`.
 * They are kept in this browser only, by "lineId|directionId", so the staff editor still has them when staff come
 * back and the home map on this browser draws them. Nobody else sees them.
 */
export type TrialStop = { stopId: string; name: string };
export type TrialNetwork = Record<string, TrialStop[]>;
/** Timetables recalculated for the trial network, by "lineId|directionId|serviceDayType" (`trial-timetables.ts`). */
export type TrialTimetables = Record<string, TimetableData>;

/** Identifier prefix of a stop created in trial mode; `core` has never seen it. */
export const TRIAL_NEW = "trial-new-";

const KEY = "metro.staff.trialNetwork";
const TIMETABLES_KEY = "metro.staff.trialTimetables";
const EMPTY: TrialNetwork = {};
const NO_TIMETABLES: TrialTimetables = {};
const listeners = new Set<() => void>();
let cached: { raw: string | null; value: TrialNetwork } = { raw: null, value: EMPTY };
let cachedTimetables: { raw: string | null; value: TrialTimetables } = { raw: null, value: NO_TIMETABLES };

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function parse(raw: string | null): TrialNetwork {
  if (!raw) return EMPTY;
  try {
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) return EMPTY;
    const valid = Object.values(value).every(
      (stops) => Array.isArray(stops) && stops.every((stop) => stop && typeof stop.stopId === "string" && typeof stop.name === "string"),
    );
    return valid ? (value as TrialNetwork) : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function readTrialNetwork(): TrialNetwork {
  const raw = storage()?.getItem(KEY) ?? null;
  if (raw !== cached.raw) cached = { raw, value: parse(raw) };
  return cached.value;
}

function parseTimetables(raw: string | null): TrialTimetables {
  if (!raw) return NO_TIMETABLES;
  try {
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) return NO_TIMETABLES;
    const valid = Object.values(value).every((timetable) => timetable && typeof timetable.lineId === "string" && Array.isArray(timetable.trips));
    return valid ? (value as TrialTimetables) : NO_TIMETABLES;
  } catch {
    return NO_TIMETABLES;
  }
}

export function readTrialTimetables(): TrialTimetables {
  const raw = storage()?.getItem(TIMETABLES_KEY) ?? null;
  if (raw !== cachedTimetables.raw) cachedTimetables = { raw, value: parseTimetables(raw) };
  return cachedTimetables.value;
}

function put(store: Storage, key: string, value: object) {
  if (Object.keys(value).length === 0) store.removeItem(key);
  else store.setItem(key, JSON.stringify(value));
}

export function writeTrialNetwork(network: TrialNetwork, timetables?: TrialTimetables) {
  const store = storage();
  if (!store) return;
  put(store, KEY, network);
  if (timetables) put(store, TIMETABLES_KEY, timetables);
  listeners.forEach((listener) => listener());
}

/** Clears the trial stops and their recalculated timetables. */
export function clearTrialNetwork() {
  writeTrialNetwork({}, {});
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === TIMETABLES_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The trial changes of this browser; none while the page is rendered on the server. */
export function useTrialNetwork(): TrialNetwork {
  return useSyncExternalStore(subscribe, readTrialNetwork, () => EMPTY);
}

/** The trial timetables of this browser; none while the page is rendered on the server. */
export function useTrialTimetables(): TrialTimetables {
  return useSyncExternalStore(subscribe, readTrialTimetables, () => NO_TIMETABLES);
}

/** A new identifier for a trial stop, after the ones already in use. */
export function nextTrialStopId(network: TrialNetwork, taken: number): string {
  const used = Object.values(network)
    .flat()
    .map((stop) => (stop.stopId.startsWith(TRIAL_NEW) ? Number(stop.stopId.slice(TRIAL_NEW.length)) : 0))
    .filter((value) => Number.isFinite(value));
  return `${TRIAL_NEW}${Math.max(0, ...used) + taken}`;
}

/**
 * The network with the trial changes: each changed direction takes its trial stops, and the line's map stops
 * (its first direction, as `/api/network` gives them) follow that direction.
 */
export function withTrialNetwork(lines: DataLine[], network: TrialNetwork): DataLine[] {
  if (Object.keys(network).length === 0) return lines;
  return lines.map((line) => {
    const directions = line.directions?.map((direction) => ({ ...direction, stops: network[`${line.lineId}|${direction.directionId}`] ?? direction.stops }));
    const first = line.directions?.[0];
    const stops = (first && network[`${line.lineId}|${first.directionId}`]) ?? line.stops;
    return { ...line, stops, ...(directions ? { directions } : {}) };
  });
}
