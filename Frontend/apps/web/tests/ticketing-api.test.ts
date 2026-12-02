// Feature 008 T022: server-side client of ticketing's occupancy API (contracts/occupancy-api.md §3).
import { afterEach, describe, expect, it, vi } from "vitest";
import { getOccupancyCounts, getOccupancyLevels } from "../lib/ticketing-api";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getOccupancyCounts", () => {
  it("sends the staff token and returns the counts", async () => {
    const fetchMock = vi.fn(async () =>
      json(200, {
        serviceDate: "2026-12-01",
        lineId: "line-1",
        directionId: "outbound",
        capacity: 80,
        trips: [{ tripId: "t-1", boardings: 41, capacity: 80, level: "MEDIUM", updatedAt: "2026-12-01T08:24:05Z" }],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await getOccupancyCounts("token-1", "2026-12-01", "line-1", "outbound");

    expect(result).toMatchObject({ kind: "success", data: { capacity: 80, trips: [{ tripId: "t-1", boardings: 41 }] } });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/api/v1/occupancy/trips?serviceDate=2026-12-01&lineId=line-1&directionId=outbound");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer token-1");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("maps 401, 403, 5xx, an unreachable service and an unexpected body", async () => {
    const answer = async (response: Response | Error) => {
      vi.stubGlobal("fetch", vi.fn(async () => (response instanceof Error ? Promise.reject(response) : response)));
      return (await getOccupancyCounts("t", "2026-12-01", "line-1", "outbound")).kind;
    };
    expect(await answer(json(401, {}))).toBe("unauthenticated");
    expect(await answer(json(403, {}))).toBe("forbidden");
    expect(await answer(json(503, {}))).toBe("unavailable");
    expect(await answer(new Error("ECONNREFUSED"))).toBe("unavailable");
    expect(await answer(json(200, { trips: "no" }))).toBe("error");
  });
});

describe("getOccupancyLevels", () => {
  it("asks in groups of at most 50 trips and merges the answers", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const ids = new URL(url).searchParams.getAll("tripId");
      return json(200, { serviceDate: "2026-12-01", levels: ids.map((tripId) => ({ tripId, level: tripId === "t-60" ? "HIGH" : "LOW" })) });
    });
    vi.stubGlobal("fetch", fetchMock);
    const ids = Array.from({ length: 60 }, (_, i) => `t-${i + 1}`);

    const levels = await getOccupancyLevels("2026-12-01", [...ids, "t-1"]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.getAll("tripId")).toHaveLength(50);
    expect(levels?.size).toBe(60);
    expect(levels?.get("t-60")).toBe("HIGH");
  });

  it("returns null when ticketing fails, so callers show no level", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("timeout"))));
    expect(await getOccupancyLevels("2026-12-01", ["t-1"])).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => json(500, {})));
    expect(await getOccupancyLevels("2026-12-01", ["t-1"])).toBeNull();
  });

  it("does not call ticketing without trips", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await getOccupancyLevels("2026-12-01", []))?.size).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
