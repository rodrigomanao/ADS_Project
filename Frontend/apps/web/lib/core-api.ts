export type NetworkLine = {
  lineId: string;
  designation: string;
};

export type LineStop = {
  stopId: string;
  name: string;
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
        typeof line.designation === "string",
    )
  );
}

function isLineStops(value: unknown, lineId: string): value is { lineId: string; stops: LineStop[] } {
  return (
    isRecord(value) &&
    value.lineId === lineId &&
    Array.isArray(value.stops) &&
    value.stops.every(
      (stop) =>
        isRecord(stop) &&
        typeof stop.stopId === "string" &&
        typeof stop.name === "string",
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
  return getJson("/api/v1/lines", isLineList);
}

export function getLineStops(lineId: string): Promise<CoreResult<{ lineId: string; stops: LineStop[] }>> {
  return getJson(`/api/v1/lines/${encodeURIComponent(lineId)}/stops`, (value) =>
    isLineStops(value, lineId),
  );
}
