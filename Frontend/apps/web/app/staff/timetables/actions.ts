"use server";

import { getLineStops, getLineTimetable, isServiceDayType } from "../../../lib/core-api";
import { callCoreAsUser, isNextRedirect } from "../../../lib/session";
import { gridFromTimetable, refusalMessage, tripsFromGrid, type GridTrip } from "../../../lib/staff-maintenance";
import { clearTimetableCache } from "../../../lib/timetable-cache";

export type TimetableSaveState =
  | { kind: "idle" }
  | { kind: "saved"; timetableVersionId: string; effectiveFrom: string; trips: number }
  | { kind: "refused"; message: string; dateTaken?: string };

type SavedVersion = { timetableVersionId: string; effectiveFrom: string };

const UNAVAILABLE = "The network service is temporarily unavailable. Try again in a moment.";

function readGrid(value: FormDataEntryValue | null): GridTrip[] | null {
  try {
    const parsed: unknown = JSON.parse(String(value ?? ""));
    if (!Array.isArray(parsed)) return null;
    return parsed.every((row) => row && Array.isArray(row.times) && row.times.every((time: unknown) => typeof time === "string"))
      ? (parsed as GridTrip[])
      : null;
  } catch {
    return null;
  }
}

/**
 * Saves a new timetable version through `core`
 * (`PUT /api/v2/staff/lines/{lineId}/directions/{directionId}/timetables/{serviceDayType}`). The grid is read
 * against the direction's current stops. Staff define the times; no source document is asked for (decision of
 * 2026-12-02). `core` checks the staff profile and Q-06 (a later service day; earlier versions are kept).
 */
export async function saveTimetable(_previous: TimetableSaveState, formData: FormData): Promise<TimetableSaveState> {
  const field = (name: string) => String(formData.get(name) ?? "").trim();
  const lineId = field("lineId");
  const directionId = field("directionId");
  const serviceDayType = field("serviceDayType");
  if (!isServiceDayType(serviceDayType)) return { kind: "refused", message: "Choose a service day." };
  if (!field("effectiveFrom")) return { kind: "refused", message: "Choose the date the timetable applies from." };
  const grid = readGrid(formData.get("trips"));
  if (!grid) return { kind: "refused", message: "The trips could not be read. Reload the page." };

  try {
    const stops = await getLineStops(lineId, directionId);
    if (stops.kind !== "success") return { kind: "refused", message: UNAVAILABLE };
    const parsed = tripsFromGrid(grid, stops.data.stops);
    if (parsed.kind === "error") return { kind: "refused", message: parsed.message };

    const response = await callCoreAsUser<SavedVersion>(
      `/api/v2/staff/lines/${encodeURIComponent(lineId)}/directions/${encodeURIComponent(directionId)}/timetables/${serviceDayType}`,
      { method: "PUT", body: { effectiveFrom: field("effectiveFrom"), trips: parsed.trips } },
    );
    if (response.status === 201 && response.body && "timetableVersionId" in response.body) {
      clearTimetableCache();
      return {
        kind: "saved",
        timetableVersionId: response.body.timetableVersionId,
        effectiveFrom: response.body.effectiveFrom,
        trips: parsed.trips.length,
      };
    }
    // A version already starts on that day (TIMETABLE_VERSION_EXISTS, 409): the page offers a later day (2026-12-04).
    const code = (response.body as { code?: unknown } | undefined)?.code;
    if (response.status === 409 && code === "TIMETABLE_VERSION_EXISTS") {
      return { kind: "refused", message: refusalMessage(response), dateTaken: field("effectiveFrom") };
    }
    return { kind: "refused", message: refusalMessage(response) };
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    return { kind: "refused", message: UNAVAILABLE };
  }
}

/** The timetable in effect today for a selection, as grid rows to edit from. */
export async function loadCurrentTrips(
  lineId: string,
  directionId: string,
  serviceDayType: string,
): Promise<{ kind: "ok"; trips: GridTrip[] } | { kind: "error"; message: string }> {
  if (!isServiceDayType(serviceDayType)) return { kind: "error", message: "Choose a service day." };
  const [stops, timetable] = await Promise.all([
    getLineStops(lineId, directionId),
    getLineTimetable(lineId, directionId, serviceDayType),
  ]);
  if (stops.kind !== "success" || timetable.kind !== "success") return { kind: "error", message: UNAVAILABLE };
  // Each trip keeps its identifier, so the preview can tell changed trips from new ones (FR-005).
  const trips = gridFromTimetable(timetable.data, stops.data.stops).map((row, index) => ({ tripId: timetable.data.trips[index].tripId, ...row }));
  return { kind: "ok", trips };
}
