"use server";

import type { LineStop } from "../../../lib/core-api";
import { callCoreAsUser, isNextRedirect } from "../../../lib/session";
import { refusalMessage } from "../../../lib/staff-maintenance";
import { clearTimetableCache } from "../../../lib/timetable-cache";

/** One stop of the sequence: an existing stop (with a new name to rename it), or a new stop that `core` creates. */
export type StopEntry = { stopId: string; name?: string } | { name: string };

export type StopSequenceState =
  | { kind: "idle" }
  | { kind: "saved"; lineId: string; directionId: string; stops: LineStop[] }
  | { kind: "refused"; message: string };

type SavedStops = { lineId: string; directionId: string; stops: LineStop[] };

function readEntries(value: FormDataEntryValue | null): StopEntry[] | null {
  try {
    const parsed: unknown = JSON.parse(String(value ?? ""));
    if (!Array.isArray(parsed)) return null;
    const entries: StopEntry[] = [];
    for (const entry of parsed) {
      if (entry && typeof entry.stopId === "string") {
        entries.push(typeof entry.name === "string" && entry.name.trim() ? { stopId: entry.stopId, name: entry.name.trim() } : { stopId: entry.stopId });
      }
      else if (entry && typeof entry.name === "string" && entry.name.trim()) entries.push({ name: entry.name.trim() });
      else return null;
    }
    return entries;
  } catch {
    return null;
  }
}

/**
 * Replaces a direction's stop sequence through `core`
 * (`PUT /api/v2/staff/lines/{lineId}/directions/{directionId}/stops`). `core` checks the staff profile, creates
 * the new stops, and keeps the published times with their stops.
 */
export async function saveStopSequence(_previous: StopSequenceState, formData: FormData): Promise<StopSequenceState> {
  const lineId = String(formData.get("lineId") ?? "");
  const directionId = String(formData.get("directionId") ?? "");
  const stops = readEntries(formData.get("stops"));
  if (!stops || stops.length === 0) return { kind: "refused", message: "The stop sequence needs at least one stop." };
  try {
    const response = await callCoreAsUser<SavedStops>(
      `/api/v2/staff/lines/${encodeURIComponent(lineId)}/directions/${encodeURIComponent(directionId)}/stops`,
      { method: "PUT", body: { stops } },
    );
    if (response.status === 200 && response.body && "stops" in response.body) {
      clearTimetableCache();
      return { kind: "saved", lineId, directionId, stops: response.body.stops };
    }
    return { kind: "refused", message: refusalMessage(response) };
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    return { kind: "refused", message: "The network service is temporarily unavailable. Try again in a moment." };
  }
}
