"use server";

import type { LineStop } from "../../../lib/core-api";
import { callCoreAsUser, isNextRedirect } from "../../../lib/session";
import { refusalMessage } from "../../../lib/staff-maintenance";
import { clearTimetableCache } from "../../../lib/timetable-cache";

/**
 * One stop of the sequence: an existing stop (with a new name to rename it), or a new stop that `core` creates. For a
 * stop the direction does not have yet, the minutes give it its times and `alsoIn` the other directions `core` adds it
 * to between the same two stops (2026-12-03, @hramos08).
 */
export type StopEntry = ({ stopId: string; name?: string } | { name: string }) & {
  minutesFromPrevious?: number;
  minutesToNext?: number;
  alsoIn?: DirectionRef[];
};

/** A time staff typed for a trip that the change would otherwise leave going backwards (FR-010). */
export type TypedStopTime = { tripId: string; stopId: string; scheduledTime: string; dayOffset: number };

export type DirectionRef = { lineId: string; directionId: string };

export type StopSequenceState =
  | { kind: "idle" }
  | { kind: "saved"; lineId: string; directionId: string; stops: LineStop[]; changedDirections: DirectionRef[] }
  | { kind: "refused"; message: string };

/** A stop of a preview; a stop the change would create has no identifier yet. */
export type PreviewStop = { stopId: string | null; name: string };
export type PreviewChange = { lineId: string; directionId: string; propagated: boolean; before: PreviewStop[]; after: PreviewStop[] };
export type TripNeedingTimes = {
  lineId: string;
  directionId: string;
  timetableVersionId: string;
  serviceDayType: string;
  effectiveFrom: string;
  tripId: string;
  stops: { stopId: string; name: string; scheduledTime: string; dayOffset: number }[];
};
export type StopSequencePreview =
  | { kind: "preview"; changes: PreviewChange[]; tripsNeedingTimes: TripNeedingTimes[] }
  | { kind: "refused"; message: string };

type SavedStops = { lineId: string; directionId: string; stops: LineStop[]; changedDirections?: DirectionRef[] };

const UNAVAILABLE = "The network service is temporarily unavailable. Try again in a moment.";
const TIME = /^\d{2}:\d{2}$/;

const minutes = (value: unknown) => (Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 999 ? (value as number) : undefined);

function readEntries(value: unknown): StopEntry[] | null {
  if (!Array.isArray(value)) return null;
  const entries: StopEntry[] = [];
  for (const entry of value) {
    let base: StopEntry;
    if (entry && typeof entry.stopId === "string") {
      base = typeof entry.name === "string" && entry.name.trim() ? { stopId: entry.stopId, name: entry.name.trim() } : { stopId: entry.stopId };
    } else if (entry && typeof entry.name === "string" && entry.name.trim()) base = { name: entry.name.trim() };
    else return null;
    const fromPrevious = minutes(entry.minutesFromPrevious);
    const toNext = minutes(entry.minutesToNext);
    const alsoIn = Array.isArray(entry.alsoIn)
      ? entry.alsoIn.filter((ref: unknown): ref is DirectionRef => {
          const item = ref as Partial<DirectionRef> | null;
          return Boolean(item && typeof item.lineId === "string" && typeof item.directionId === "string");
        })
      : [];
    entries.push({
      ...base,
      ...(fromPrevious !== undefined && { minutesFromPrevious: fromPrevious }),
      ...(toNext !== undefined && { minutesToNext: toNext }),
      ...(alsoIn.length > 0 && { alsoIn: alsoIn.map(({ lineId, directionId }: DirectionRef) => ({ lineId, directionId })) }),
    });
  }
  return entries;
}

function readTypedTimes(value: unknown): TypedStopTime[] | null {
  if (!Array.isArray(value)) return null;
  const valid = value.every(
    (entry) =>
      entry &&
      typeof entry.tripId === "string" &&
      typeof entry.stopId === "string" &&
      typeof entry.scheduledTime === "string" &&
      TIME.test(entry.scheduledTime) &&
      Number.isInteger(entry.dayOffset) &&
      entry.dayOffset >= 0,
  );
  return valid ? value.map(({ tripId, stopId, scheduledTime, dayOffset }) => ({ tripId, stopId, scheduledTime, dayOffset })) : null;
}

function parse(value: FormDataEntryValue | null, fallback: unknown): unknown {
  if (value === null || value === "") return fallback;
  try {
    return JSON.parse(String(value));
  } catch {
    return null;
  }
}

const stopsPath = (lineId: string, directionId: string) =>
  `/api/v2/staff/lines/${encodeURIComponent(lineId)}/directions/${encodeURIComponent(directionId)}/stops`;

/**
 * What a stop-sequence change would do, from `core` (`POST .../stops/preview`, D-5): the directions it changes,
 * this one and those that share a reordered stretch, and the trips whose times would go backwards. Nothing is saved.
 */
export async function previewStopSequence(
  lineId: string,
  directionId: string,
  stops: StopEntry[],
  stopTimes: TypedStopTime[],
): Promise<StopSequencePreview> {
  const entries = readEntries(stops);
  const typed = readTypedTimes(stopTimes);
  if (!entries || entries.length === 0 || !typed) return { kind: "refused", message: "The stop sequence needs at least one stop." };
  try {
    const response = await callCoreAsUser<{ changes: PreviewChange[]; tripsNeedingTimes: TripNeedingTimes[] }>(
      `${stopsPath(lineId, directionId)}/preview`,
      { method: "POST", body: typed.length ? { stops: entries, stopTimes: typed } : { stops: entries } },
    );
    const body = response.body;
    if (response.status === 200 && body && "changes" in body && Array.isArray(body.changes)) {
      return { kind: "preview", changes: body.changes, tripsNeedingTimes: body.tripsNeedingTimes ?? [] };
    }
    return { kind: "refused", message: refusalMessage(response) };
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    return { kind: "refused", message: UNAVAILABLE };
  }
}

/**
 * Replaces a direction's stop sequence through `core`
 * (`PUT /api/v2/staff/lines/{lineId}/directions/{directionId}/stops`). `core` checks the staff profile, creates
 * the new stops, applies the change to the directions that share a reordered stretch (D-5) and saves the typed
 * times with it. The passenger cache is cleared so the map and line pages show the new order at once (D-3).
 */
export async function saveStopSequence(_previous: StopSequenceState, formData: FormData): Promise<StopSequenceState> {
  const lineId = String(formData.get("lineId") ?? "");
  const directionId = String(formData.get("directionId") ?? "");
  const stops = readEntries(parse(formData.get("stops"), null));
  if (!stops || stops.length === 0) return { kind: "refused", message: "The stop sequence needs at least one stop." };
  const typed = readTypedTimes(parse(formData.get("stopTimes"), []));
  if (!typed) return { kind: "refused", message: "The typed times could not be read. Review the changes again." };
  try {
    const response = await callCoreAsUser<SavedStops>(stopsPath(lineId, directionId), {
      method: "PUT",
      body: typed.length ? { stops, stopTimes: typed } : { stops },
    });
    if (response.status === 200 && response.body && "stops" in response.body) {
      clearTimetableCache();
      return { kind: "saved", lineId, directionId, stops: response.body.stops, changedDirections: response.body.changedDirections ?? [] };
    }
    return { kind: "refused", message: refusalMessage(response) };
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    return { kind: "refused", message: UNAVAILABLE };
  }
}
