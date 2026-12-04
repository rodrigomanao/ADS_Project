export type NetworkLine = {
  lineId: string;
  designation: string;
  directions: NetworkDirection[];
};

export type NetworkDirection = {
  directionId: string;
  originLabel: string;
  destinationLabel: string;
};

export type LineStop = {
  stopId: string;
  name: string;
};

/** Stops of a whole line, in `core`'s order (`GET /api/v1/lines/{lineId}/stops`). */
export type LineStops = {
  lineId: string;
  stops: LineStop[];
};

export type DirectionalLineStops = {
  lineId: string;
  directionId: string;
  stops: LineStop[];
};

export type ServiceDayType = "WEEKDAY" | "SATURDAY" | "SUNDAY_OR_HOLIDAY";

export type TimetableData = {
  lineId: string;
  directionId: string;
  serviceDayType: ServiceDayType;
  source?: { documentName: string; url?: string | null } | null;
  trips: {
    tripId: string;
    stops: { stopId: string; name: string; scheduledTime: string; dayOffset: number }[];
  }[];
};

export type CoreResult<T> =
  | { kind: "success"; data: T }
  | { kind: "not-found" }
  | { kind: "unavailable" }
  | { kind: "error" };

const CORE_TIMEOUT_MS = 5000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isLineList(value: unknown): value is NetworkLine[] {
  return (
    Array.isArray(value) &&
    value.every(
      (line) =>
        isRecord(line) &&
        typeof line.lineId === "string" &&
        typeof line.designation === "string" &&
        Array.isArray(line.directions) &&
        line.directions.every(
          (direction) =>
            isRecord(direction) &&
            typeof direction.directionId === "string" &&
            typeof direction.originLabel === "string" &&
            typeof direction.destinationLabel === "string",
        ),
    )
  );
}

function isLineStops(value: unknown, lineId: string, directionId: string): value is DirectionalLineStops {
  return (
    isRecord(value) &&
    value.lineId === lineId &&
    value.directionId === directionId &&
    Array.isArray(value.stops) &&
    value.stops.every(
      (stop) =>
        isRecord(stop) &&
        typeof stop.stopId === "string" &&
        typeof stop.name === "string" &&
        typeof stop.name === "string",
    )
  );
}

function isWholeLineStops(value: unknown, lineId: string): value is LineStops {
  return (
    isRecord(value) &&
    value.lineId === lineId &&
    Array.isArray(value.stops) &&
    value.stops.every((stop) => isRecord(stop) && typeof stop.stopId === "string" && typeof stop.name === "string")
  );
}

export function isServiceDayType(value: unknown): value is ServiceDayType {
  return value === "WEEKDAY" || value === "SATURDAY" || value === "SUNDAY_OR_HOLIDAY";
}

function isTimetable(value: unknown, lineId: string, directionId: string, serviceDayType: ServiceDayType): value is TimetableData {
  if (
    !isRecord(value) ||
    value.lineId !== lineId ||
    value.directionId !== directionId ||
    value.serviceDayType !== serviceDayType ||
    !Array.isArray(value.trips)
  ) {
    return false;
  }

  const sourceIsValid =
    value.source === undefined ||
    value.source === null ||
    (isRecord(value.source) &&
      typeof value.source.documentName === "string" &&
      (value.source.url === undefined || value.source.url === null || typeof value.source.url === "string"));
  return (
    sourceIsValid &&
    value.trips.every(
      (trip) =>
        isRecord(trip) &&
        typeof trip.tripId === "string" &&
        Array.isArray(trip.stops) &&
        trip.stops.every(
          (stop) =>
            isRecord(stop) &&
            typeof stop.stopId === "string" &&
            typeof stop.scheduledTime === "string" &&
            /^\d{2}:\d{2}$/.test(stop.scheduledTime) &&
            Number.isInteger(stop.dayOffset) &&
            Number(stop.dayOffset) >= 0,
        ),
    )
  );
}

async function getJson<T>(
  path: string,
  isExpectedShape: (value: unknown) => value is T,
): Promise<CoreResult<T>> {
  const baseUrl = (process.env.CORE_API_URL ?? "http://localhost:8080").replace(/\/+$/, "");
  const timeoutSignal = AbortSignal.timeout(CORE_TIMEOUT_MS);
  let response: Response;

  try {
    response = await fetch(`${baseUrl}${path}`, {
      cache: "no-store",
      signal: timeoutSignal,
    });
  } catch (error) {
    console.error("Could not reach core for a network consultation.", error);
    return { kind: "unavailable" };
  }

  if (response.status === 404) {
    return { kind: "not-found" };
  }
  if (response.status >= 500) {
    return { kind: "unavailable" };
  }
  if (!response.ok) {
    return { kind: "error" };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    if (timeoutSignal.aborted) {
      console.error("Core timed out while returning a network consultation.", error);
      return { kind: "unavailable" };
    }
    console.error("Core returned an unreadable network response.", error);
    return { kind: "error" };
  }

  if (!isExpectedShape(body)) {
    console.error("Core returned a network response that does not match the expected contract.");
    return { kind: "error" };
  }

  return { kind: "success", data: body };
}

export function getLines(): Promise<CoreResult<NetworkLine[]>> {
  return getJson("/api/v2/lines", isLineList);
}

export function getLineStops(lineId: string, directionId: string): Promise<CoreResult<DirectionalLineStops>> {
  return getJson(
    `/api/v2/lines/${encodeURIComponent(lineId)}/stops?directionId=${encodeURIComponent(directionId)}`,
    (value) => isLineStops(value, lineId, directionId),
  );
}

/**
 * Stops of a line that has no directions yet. The directional seed (003 T009) waits for team-approved
 * data; until a line has directions, the passenger pages show its stops from the v1 operation, which
 * `core` keeps for existing consumers (003 T007).
 */
export function getLineStopsWithoutDirection(lineId: string): Promise<CoreResult<LineStops>> {
  return getJson(`/api/v1/lines/${encodeURIComponent(lineId)}/stops`, (value) => isWholeLineStops(value, lineId));
}

export function getLineTimetable(
  lineId: string,
  directionId: string,
  serviceDayType: ServiceDayType,
): Promise<CoreResult<TimetableData>> {
  return getJson(
    `/api/v2/lines/${encodeURIComponent(lineId)}/timetables?directionId=${encodeURIComponent(directionId)}&serviceDayType=${encodeURIComponent(serviceDayType)}`,
    (value) => isTimetable(value, lineId, directionId, serviceDayType),
  );
}
