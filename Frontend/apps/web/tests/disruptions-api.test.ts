// Feature 004 T016: server-side staff calls to core's disruptions API (contracts/disruptions-api.yaml; P-09).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const redirect = vi.fn((url: string) => {
  throw Object.assign(new Error("redirect"), { digest: `NEXT_REDIRECT;replace;${url};307;` });
});
vi.mock("next/navigation", () => ({ redirect: (url: string) => redirect(url) }));

let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "metro_session" && cookieToken ? { name, value: cookieToken } : undefined),
  }),
}));

import {
  closeDisruption,
  createDisruption,
  getDisruptionEffects,
  listDisruptions,
  type NewDisruption,
} from "../lib/disruptions-api";

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const token = () =>
  [encode({ alg: "RS256" }), encode({ sub: "a", profile: "STAFF", exp: Math.floor(Date.now() / 1000) + 3600 }), "sig"].join(".");
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const stored = {
  disruptionId: "9b2f7c1e-54a3-4f0b-9a0e-6f2b1d7c8e40",
  type: "DELAY",
  scope: "LINE",
  lineId: "line-1",
  tripId: null,
  serviceDate: null,
  stopId: null,
  periodStart: "2026-12-03T10:00:00Z",
  periodEnd: "2026-12-03T12:00:00Z",
  delayMinutes: 10,
  affectedStopIds: [],
  notice: null,
  state: "UPCOMING",
  createdBy: "Ana Staff",
  createdAt: "2026-12-03T09:40:00Z",
  closedBy: null,
  closedAt: null,
};
const request: NewDisruption = {
  requestId: "0f6a1c52-7d0b-4d0e-8a55-3f1d8a3c9b11",
  type: "DELAY",
  scope: "LINE",
  lineId: "line-1",
  periodStart: "2026-12-03T10:00",
  periodEnd: "2026-12-03T12:00",
  delayMinutes: 10,
};
const error = (code: string, fieldErrors?: object[]) => ({ code, message: "m", correlationId: "c", fieldErrors });

let fetchMock: ReturnType<typeof vi.fn>;

function answer(value: Response | Error) {
  fetchMock = vi.fn(async () => {
    if (value instanceof Error) throw value;
    return value;
  });
  vi.stubGlobal("fetch", fetchMock);
}

beforeEach(() => {
  cookieToken = token();
  redirect.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("createDisruption", () => {
  it("sends the request once, with the token and a time limit", async () => {
    answer(json(201, stored));

    expect(await createDisruption(request)).toEqual({ kind: "created", disruption: stored });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/disruptions$/);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual(request);
    expect(new Headers(init.headers).get("Authorization")).toBe(`Bearer ${cookieToken}`);
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.cache).toBe("no-store");
  });

  it("tells a repetition from a new one", async () => {
    answer(json(200, stored));
    expect(await createDisruption(request)).toEqual({ kind: "repeated", disruption: stored });
  });

  it("gives the wrong fields", async () => {
    answer(json(400, error("VALIDATION_FAILED", [{ field: "lineId", message: "does not exist" }])));
    expect(await createDisruption(request)).toEqual({
      kind: "invalid",
      fieldErrors: [{ field: "lineId", message: "does not exist" }],
    });
    answer(json(400, error("VALIDATION_FAILED")));
    expect(await createDisruption(request)).toEqual({ kind: "invalid", fieldErrors: [] });
  });

  it("maps the other refusals", async () => {
    answer(json(409, error("DISRUPTION_REQUEST_REUSED")));
    expect(await createDisruption(request)).toEqual({ kind: "reused" });
    answer(json(403, error("FORBIDDEN")));
    expect(await createDisruption(request)).toEqual({ kind: "forbidden" });
  });

  it.each([
    ["no connection", new Error("ECONNREFUSED")],
    ["a time-out", Object.assign(new Error("timeout"), { name: "TimeoutError" })],
    ["503", json(503, error("SERVICE_UNAVAILABLE"))],
    ["500", json(500, error("INTERNAL_ERROR"))],
    ["an answer it cannot read", json(201, { type: "DELAY" })],
    ["an unexpected conflict", json(409, error("OTHER"))],
  ])("does not know the result after %s, and does not try again", async (_name, value) => {
    answer(value);
    expect(await createDisruption(request)).toEqual({ kind: "unknown" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("sends an expired session to sign in", async () => {
    answer(json(401, error("UNAUTHENTICATED")));
    await expect(createDisruption(request)).rejects.toMatchObject({ digest: expect.stringContaining("NEXT_REDIRECT") });
    expect(redirect).toHaveBeenCalledWith("/api/session/expired");
  });

  it("does not call core without a session", async () => {
    cookieToken = undefined;
    answer(json(201, stored));
    await expect(createDisruption(request)).rejects.toMatchObject({ digest: expect.stringContaining("NEXT_REDIRECT") });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("listDisruptions", () => {
  it("gives the list, and what failed otherwise", async () => {
    answer(json(200, [stored]));
    expect(await listDisruptions()).toEqual({ kind: "success", disruptions: [stored] });
    expect((fetchMock.mock.calls[0] as [string, RequestInit])[1].method).toBe("GET");
    answer(json(403, error("FORBIDDEN")));
    expect(await listDisruptions()).toEqual({ kind: "forbidden" });
    answer(new Error("ECONNREFUSED"));
    expect(await listDisruptions()).toEqual({ kind: "unavailable" });
    answer(json(503, error("SERVICE_UNAVAILABLE")));
    expect(await listDisruptions()).toEqual({ kind: "unavailable" });
    answer(json(200, [{ ...stored, state: "LATER" }]));
    expect(await listDisruptions()).toEqual({ kind: "unavailable" });
    answer(json(200, {}));
    expect(await listDisruptions()).toEqual({ kind: "unavailable" });
  });
});

describe("closeDisruption", () => {
  it("closes, or says why not", async () => {
    const closed = { ...stored, state: "CLOSED", closedBy: "Rui", closedAt: "2026-12-03T10:00:00Z" };
    answer(json(200, closed));
    expect(await closeDisruption(stored.disruptionId)).toEqual({ kind: "closed", disruption: closed });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/disruptions\/9b2f7c1e-54a3-4f0b-9a0e-6f2b1d7c8e40\/closure$/);
    expect(init.method).toBe("POST");
    answer(json(409, error("DISRUPTION_ENDED")));
    expect(await closeDisruption("x")).toEqual({ kind: "ended" });
    answer(json(404, error("DISRUPTION_NOT_FOUND")));
    expect(await closeDisruption("x")).toEqual({ kind: "not-found" });
    answer(json(403, error("FORBIDDEN")));
    expect(await closeDisruption("x")).toEqual({ kind: "forbidden" });
    answer(new Error("ECONNREFUSED"));
    expect(await closeDisruption("x")).toEqual({ kind: "unknown" });
    answer(json(503, error("SERVICE_UNAVAILABLE")));
    expect(await closeDisruption("x")).toEqual({ kind: "unknown" });
  });

  it("keeps the identifier inside its place in the address", async () => {
    answer(json(404, error("DISRUPTION_NOT_FOUND")));
    await closeDisruption("../accounts/me?x=");
    expect((fetchMock.mock.calls[0] as [string])[0]).toContain("/api/v1/disruptions/..%2Faccounts%2Fme%3Fx%3D/closure");
  });
});

describe("getDisruptionEffects (T023)", () => {
  const effects = {
    serviceDate: "2026-12-03",
    disruptions: [
      { disruptionId: "d", type: "DELAY", periodStart: "2026-12-03T10:00:00Z", periodEnd: "2026-12-03T12:00:00Z", notice: null },
    ],
    trips: [{ tripId: "t", cancelled: false, delayMinutes: 10, notServedStopIds: [], disruptionIds: ["d"] }],
    stops: [{ stopId: "s", lineId: null, until: "2026-12-03T12:00:00Z", disruptionIds: ["d"] }],
  };

  it("asks once, without a session, not cached and with 1.5 seconds", async () => {
    cookieToken = undefined;
    const timeout = vi.spyOn(AbortSignal, "timeout");
    answer(json(200, effects));

    expect(await getDisruptionEffects("2026-12-03")).toEqual(effects);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8080/api/v1/disruptions/effects?serviceDate=2026-12-03");
    expect(init.cache).toBe("no-store");
    expect(init.headers).not.toHaveProperty("Authorization");
    expect(timeout).toHaveBeenCalledWith(1500);
  });

  it.each([
    ["no answer", new Error("ECONNREFUSED")],
    ["time out", Object.assign(new Error("timeout"), { name: "TimeoutError" })],
    ["503", json(503, { code: "SERVICE_UNAVAILABLE" })],
    ["400", json(400, { code: "VALIDATION_FAILED" })],
    ["not JSON", new Response("<html>", { status: 200 })],
    ["null", json(200, null)],
    ["no lists", json(200, { serviceDate: "2026-12-03" })],
    ["another day", json(200, { ...effects, serviceDate: "2026-12-02" })],
    ["wrong trip", json(200, { ...effects, trips: [{ ...effects.trips[0], cancelled: "no" }] })],
    ["wrong delay", json(200, { ...effects, trips: [{ ...effects.trips[0], delayMinutes: "10" }] })],
    ["wrong stop", json(200, { ...effects, stops: [{ ...effects.stops[0], until: "soon" }] })],
    ["wrong notice", json(200, { ...effects, disruptions: [{ ...effects.disruptions[0], notice: 1 }] })],
  ])("is null, never an error: %s", async (_name, value) => {
    answer(value);
    expect(await getDisruptionEffects("2026-12-03")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
