// Feature 008 T020: the staff occupancy route and board (FR-007–FR-010, FR-012).
import { act, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getLineTimetable } from "../lib/core-api";
import { getOccupancyCounts } from "../lib/ticketing-api";
import { clearTimetableCache } from "../lib/timetable-cache";

let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "metro_session" && cookieToken ? { name, value: cookieToken } : undefined),
  }),
}));
vi.mock("../lib/core-api", async (original) => ({
  ...(await original<typeof import("../lib/core-api")>()),
  getLineTimetable: vi.fn(),
}));
vi.mock("../lib/ticketing-api", async (original) => ({
  ...(await original<typeof import("../lib/ticketing-api")>()),
  getOccupancyCounts: vi.fn(),
}));

import { GET } from "../app/api/staff/occupancy/route";
import { OccupancyBoard, REFRESH_MS } from "../app/staff/occupancy/OccupancyBoard";

function token(profile: "STAFF" | "PASSENGER"): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  return [encode({ alg: "RS256" }), encode({ sub: "a", profile, iat: now, exp: now + 3600 }), "sig"].join(".");
}

const stop = (stopId: string, name: string, scheduledTime: string) => ({ stopId, name, scheduledTime, dayOffset: 0 });
const request = (query = "lineId=line-1&directionId=outbound&serviceDate=2026-11-30") =>
  new Request(`http://localhost/api/staff/occupancy?${query}`);

beforeEach(() => {
  clearTimetableCache();
  vi.mocked(getLineTimetable).mockImplementation(async (lineId, directionId, serviceDayType) => ({
    kind: "success",
    data: {
      lineId,
      directionId,
      serviceDayType,
      source: null,
      trips: [
        { tripId: "t-1", stops: [stop("po", "Portagem", "07:10"), stop("se", "Serpins", "08:20")] },
        { tripId: "t-2", stops: [stop("po", "Portagem", "07:40"), stop("lo", "Lousã", "08:35")] },
      ],
    },
  }));
});

afterEach(() => {
  cookieToken = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("GET /api/staff/occupancy", () => {
  it("refuses anonymous visitors and passengers", async () => {
    expect((await GET(request())).status).toBe(401);
    cookieToken = token("PASSENGER");
    expect((await GET(request())).status).toBe(403);
    expect(vi.mocked(getOccupancyCounts)).not.toHaveBeenCalled();
  });

  it("lists every scheduled trip in order, with 0 of 80 and Low when nobody boarded", async () => {
    cookieToken = token("STAFF");
    vi.mocked(getOccupancyCounts).mockResolvedValue({
      kind: "success",
      data: {
        serviceDate: "2026-11-30",
        lineId: "line-1",
        directionId: "outbound",
        capacity: 80,
        trips: [{ tripId: "t-2", boardings: 69, capacity: 80, level: "HIGH", updatedAt: "2026-11-30T07:45:00Z" }],
      },
    });

    const response = await GET(request());

    expect(response.status).toBe(200);
    expect(vi.mocked(getLineTimetable)).toHaveBeenCalledWith("line-1", "outbound", "WEEKDAY");
    expect(vi.mocked(getOccupancyCounts)).toHaveBeenCalledWith(cookieToken, "2026-11-30", "line-1", "outbound");
    expect(await response.json()).toMatchObject({
      occupancy: "available",
      trips: [
        { tripId: "t-1", departure: "07:10", origin: "Portagem", destination: "Serpins", boardings: 0, capacity: 80, level: "LOW" },
        { tripId: "t-2", departure: "07:40", destination: "Lousã", boardings: 69, capacity: 80, level: "HIGH" },
      ],
    });
  });

  it("keeps the trip list without counts when ticketing is unavailable", async () => {
    cookieToken = token("STAFF");
    vi.mocked(getOccupancyCounts).mockResolvedValue({ kind: "unavailable" });

    const body = await (await GET(request())).json();

    expect(body.occupancy).toBe("unavailable");
    expect(body.trips).toHaveLength(2);
    expect(body.trips[0]).toMatchObject({ tripId: "t-1", boardings: null, level: null });
  });

  it("answers 400 for a missing line or a malformed date", async () => {
    cookieToken = token("STAFF");
    expect((await GET(request("directionId=outbound"))).status).toBe(400);
    expect((await GET(request("lineId=line-1&directionId=outbound&serviceDate=30-11-2026"))).status).toBe(400);
  });
});

describe("staff occupancy board", () => {
  const lines = [
    { lineId: "line-1", designation: "República – Serpins", colour: "red", directions: [{ directionId: "outbound", label: "To Serpins" }] },
  ];
  const answer = (boardings: number | null, occupancy: "available" | "unavailable" = "available") => ({
    serviceDate: "2026-11-30",
    lineId: "line-1",
    directionId: "outbound",
    occupancy,
    trips: [
      { tripId: "t-1", departure: "07:10", origin: "Portagem", destination: "Serpins", boardings, capacity: boardings === null ? null : 80, level: boardings === null ? null : boardings >= 69 ? "HIGH" : "LOW" },
    ],
  });
  const respond = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  it("shows each trip's count, share and level, states the boardings-only limit, and refreshes", async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respond(answer(12)))
      .mockResolvedValue(respond(answer(70)));
    vi.stubGlobal("fetch", fetchMock);

    render(<OccupancyBoard lines={lines} today="2026-11-30" />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByText(/boardings only/i)).toBeTruthy();
    const row = screen.getByRole("listitem");
    expect(within(row).getByText("07:10")).toBeTruthy();
    expect(within(row).getByText(/12 of 80/)).toBeTruthy();
    expect(within(row).getByText(/15%/)).toBeTruthy();
    expect(within(row).getByText("Low")).toBeTruthy();
    expect(String(fetchMock.mock.calls[0][0])).toContain("serviceDate=2026-11-30");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(REFRESH_MS);
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(within(screen.getByRole("listitem")).getByText(/70 of 80/)).toBeTruthy();
    expect(within(screen.getByRole("listitem")).getByText("High")).toBeTruthy();
  });

  it("says when occupancy is unavailable and keeps the trips", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respond(answer(null, "unavailable"))));

    render(<OccupancyBoard lines={lines} today="2026-11-30" />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByRole("alert").textContent).toMatch(/occupancy is temporarily unavailable/i);
    expect(within(screen.getByRole("listitem")).getByText("07:10")).toBeTruthy();
  });

  it("asks to sign in again when the session has ended", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respond({}, 401)));

    render(<OccupancyBoard lines={lines} today="2026-11-30" />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByRole("alert").textContent).toMatch(/session has ended/i);
  });
});
