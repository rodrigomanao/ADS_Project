// Feature 009 T016: server-side access to `notification` (notification-api.yaml; research P-10).
import {
  countUnread,
  getPreferences,
  listNotifications,
  listSubscriptions,
  markRead,
  NOTIFICATIONS_TIMEOUT_MS,
  setPreference,
  subscribe,
  unsubscribe,
} from "../lib/notifications-api";

const line = { kind: "LINE", targetId: "line-1", label: "República – Serpins", createdAt: "2026-12-03T10:00:00Z" };
const preferences = ["DELAY", "CANCELLATION", "DIVERSION", "STOP", "SCHEDULE"].map((changeType) => ({ changeType, enabled: true }));

const answer = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status });

describe("notifications-api, subscriptions and preferences", () => {
  const fetchMock = vi.fn();
  const sent = () => fetchMock.mock.calls[0] as [string, RequestInit];

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NOTIFICATION_API_URL", "http://notification:8080/");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("lists the caller's subscriptions with the bearer token", async () => {
    fetchMock.mockResolvedValue(answer(200, [line]));

    expect(await listSubscriptions("token-1")).toEqual({ kind: "success", data: [line] });
    const [url, init] = sent();
    expect(url).toBe("http://notification:8080/api/v1/subscriptions");
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer token-1");
    expect(init.cache).toBe("no-store");
  });

  it.each([
    ["LINE", "lines"],
    ["STOP", "stops"],
    ["TRIP", "trips"],
  ] as const)("subscribes to a %s by its address, without a body", async (kind, path) => {
    fetchMock.mockResolvedValue(answer(201, { ...line, kind }));

    expect(await subscribe("token-1", kind, "São José/1?x")).toEqual({
      kind: "success",
      data: { subscription: { ...line, kind }, created: true },
    });
    const [url, init] = sent();
    expect(url).toBe(`http://notification:8080/api/v1/subscriptions/${path}/S%C3%A3o%20Jos%C3%A9%2F1%3Fx`);
    expect(init.method).toBe("PUT");
    expect(init.body).toBeUndefined();
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer token-1");
  });

  it("tells a subscription that already existed", async () => {
    fetchMock.mockResolvedValue(answer(200, line));

    expect(await subscribe("token-1", "LINE", "line-1")).toEqual({ kind: "success", data: { subscription: line, created: false } });
  });

  it("cancels, with no content in the answer", async () => {
    fetchMock.mockResolvedValue(answer(204));

    expect(await unsubscribe("token-1", "STOP", "s 1")).toEqual({ kind: "success", data: null });
    const [url, init] = sent();
    expect(url).toBe("http://notification:8080/api/v1/subscriptions/stops/s%201");
    expect(init.method).toBe("DELETE");
  });

  it("reads and changes preferences", async () => {
    fetchMock.mockResolvedValueOnce(answer(200, preferences));
    expect(await getPreferences("token-1")).toEqual({ kind: "success", data: preferences });
    expect(sent()[0]).toBe("http://notification:8080/api/v1/preferences");

    fetchMock.mockReset();
    fetchMock.mockResolvedValue(answer(200, { changeType: "DELAY", enabled: false }));
    expect(await setPreference("token-1", "DELAY", false)).toEqual({ kind: "success", data: { changeType: "DELAY", enabled: false } });
    const [url, init] = sent();
    expect(url).toBe("http://notification:8080/api/v1/preferences/DELAY");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body as string)).toEqual({ enabled: false });
  });

  it.each([
    [404, "TARGET_NOT_FOUND"],
    [503, "NETWORK_UNAVAILABLE"],
    [400, "VALIDATION_FAILED"],
  ])("maps a refusal %i %s to its code", async (status, code) => {
    fetchMock.mockResolvedValue(answer(status, { code, message: "No.", correlationId: "c-1" }));

    expect(await subscribe("token-1", "LINE", "line-1")).toEqual({ kind: "refused", code });
  });

  const operations: [string, () => Promise<unknown>][] = [
    ["listing", () => listSubscriptions("t")],
    ["subscribing", () => subscribe("t", "LINE", "line-1")],
    ["cancelling", () => unsubscribe("t", "LINE", "line-1")],
    ["reading preferences", () => getPreferences("t")],
    ["changing a preference", () => setPreference("t", "STOP", true)],
  ];

  describe.each(operations)("%s", (_name, run) => {
    it("maps 401 to an ended session and 403 to not allowed", async () => {
      fetchMock.mockResolvedValueOnce(answer(401, { code: "UNAUTHENTICATED" }));
      expect(await run()).toEqual({ kind: "unauthenticated" });
      fetchMock.mockResolvedValueOnce(answer(403, { code: "FORBIDDEN" }));
      expect(await run()).toEqual({ kind: "forbidden" });
    });

    it.each([
      ["a network failure", () => Promise.reject(new TypeError("fetch failed"))],
      ["a timeout", () => Promise.reject(new DOMException("late", "TimeoutError"))],
      ["a 503", () => Promise.resolve(answer(503, { code: "SERVICE_UNAVAILABLE" }))],
      ["a 502 page that is not JSON", () => Promise.resolve(new Response("<html>", { status: 502 }))],
      ["a success that is not of the contract", () => Promise.resolve(answer(200, { hello: "world" }))],
      ["a list with something else", () => Promise.resolve(answer(200, [{ kind: "LINE" }]))],
    ])("is unavailable after %s, and is not repeated", async (_case, result) => {
      fetchMock.mockImplementation(result);

      expect(await run()).toEqual({ kind: "unavailable" });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("has 5 seconds", async () => {
      const timeout = vi.spyOn(AbortSignal, "timeout");
      fetchMock.mockRejectedValue(new TypeError("fetch failed"));
      await run();

      expect(NOTIFICATIONS_TIMEOUT_MS).toBe(5000);
      expect(timeout).toHaveBeenCalledWith(5000);
    });
  });

  it.each([
    ["three types", preferences.slice(1)],
    ["one type twice", [preferences[0], ...preferences.slice(0, 3)]],
    ["a type that does not exist", [...preferences.slice(1), { changeType: "OTHER", enabled: true }]],
  ])("refuses preferences with %s", async (_case, body) => {
    fetchMock.mockResolvedValue(answer(200, body));

    expect(await getPreferences("t")).toEqual({ kind: "unavailable" });
  });
});

// Feature 009 T029: the inbox (P-09, P-10).
describe("notifications-api, inbox", () => {
  const fetchMock = vi.fn();
  const sent = () => fetchMock.mock.calls[0] as [string, RequestInit];
  const notification = {
    id: 7,
    changeId: "0b6f5c1e-0000-4000-8000-000000000001",
    type: "DELAY",
    scope: "TRIP",
    line: { id: "line-1", name: "República – Serpins" },
    tripId: "trip-1",
    direction: { id: "out", name: "República → Serpins" },
    serviceDate: "2026-12-03",
    departureAt: "2026-12-03T08:00:00Z",
    stops: [{ id: "me", name: "Mercado" }],
    periodStart: "2026-12-03T08:00:00Z",
    periodEnd: "2026-12-03T09:00:00Z",
    delayMinutes: 15,
    notice: "Works.",
    because: ["República – Serpins"],
    receivedAt: "2026-12-03T07:30:00Z",
    read: false,
  };
  // Only what the contract requires.
  const least: Record<string, unknown> = { ...notification, scope: "STOP", type: "STOP" };
  for (const field of ["line", "tripId", "direction", "serviceDate", "departureAt", "delayMinutes", "notice"]) delete least[field];

  const schedule = {
    id: 8,
    changeId: "0b6f5c1e-0000-4000-8000-000000000002",
    type: "SCHEDULE",
    line: { id: "line-1", name: "República – Serpins" },
    direction: { id: "out", name: "República → Serpins" },
    serviceDayType: "WEEKDAY",
    effectiveFrom: "2026-12-14",
    because: ["08:00 trip"],
    endingTrips: ["08:00 trip"],
    receivedAt: "2026-12-04T07:30:00Z",
    read: false,
  };

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NOTIFICATION_API_URL", "http://notification:8080/");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("reads a timetable change beside the disruptions (009 T050)", async () => {
    const page = { notifications: [schedule, notification], more: false };
    fetchMock.mockResolvedValue(answer(200, page));

    expect(await listNotifications("t")).toEqual({ kind: "success", data: page });
  });

  it("keeps only what every notification has of a kind it does not know (009 T050)", async () => {
    fetchMock.mockResolvedValue(answer(200, { notifications: [{ ...notification, type: "NEW", scope: 1, stops: null }, schedule], more: false }));

    const { id, changeId, because, receivedAt, read } = notification;
    expect(await listNotifications("t")).toEqual({
      kind: "success",
      data: { notifications: [{ id, changeId, because, receivedAt, read, type: "OTHER" }, schedule], more: false },
    });
  });

  it.each([
    ["line", undefined],
    ["direction", "out"],
    ["serviceDayType", "MONDAY"],
    ["effectiveFrom", "2026-12-14T00:00:00Z"],
    ["effectiveFrom", "2026-13-14"],
    ["effectiveFrom", undefined],
    ["endingTrips", undefined],
    ["endingTrips", [1]],
    ["because", null],
    ["id", 0],
  ])("refuses a timetable change whose %s is %s (009 T050)", async (field, value) => {
    fetchMock.mockResolvedValue(answer(200, { notifications: [{ ...schedule, [field]: value }], more: false }));

    expect(await listNotifications("t")).toEqual({ kind: "unavailable" });
  });

  it.each([
    [undefined, "http://notification:8080/api/v1/notifications"],
    ["41", "http://notification:8080/api/v1/notifications?before=41"],
  ])("lists a page, before %s", async (before, address) => {
    const page = { notifications: [notification, least], more: true };
    fetchMock.mockResolvedValue(answer(200, page));

    expect(await listNotifications("token-1", before)).toEqual({ kind: "success", data: page });
    const [url, init] = sent();
    expect(url).toBe(address);
    expect(init.method).toBe("GET");
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer token-1");
    expect(init.cache).toBe("no-store");
  });

  it("marks the identifiers given", async () => {
    fetchMock.mockResolvedValue(answer(200, { unread: 3 }));

    expect(await markRead("token-1", [7, 9])).toEqual({ kind: "success", data: { unread: 3 } });
    const [url, init] = sent();
    expect(url).toBe("http://notification:8080/api/v1/notifications/read");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ notificationIds: [7, 9] });
    expect(new Headers(init.headers).get("Content-Type")).toBe("application/json");
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer token-1");
  });

  it("counts what is not read", async () => {
    fetchMock.mockResolvedValue(answer(200, { unread: 0 }));

    expect(await countUnread("token-1")).toEqual({ kind: "success", data: { unread: 0 } });
    expect(sent()[0]).toBe("http://notification:8080/api/v1/notifications/unread-count");
    expect(new Headers(sent()[1].headers).get("Authorization")).toBe("Bearer token-1");
  });

  it.each([[-1], [1.5], ["2"], [null], [undefined]])("does not take %s as a number of unread ones", async (unread) => {
    fetchMock.mockImplementation(async () => answer(200, { unread }));

    expect(await countUnread("t")).toEqual({ kind: "unavailable" });
    expect(await markRead("t", [1])).toEqual({ kind: "unavailable" });
  });

  it.each([
    ["id", 0],
    ["id", 1.5],
    ["id", "7"],
    ["type", 4],
    ["type", ""],
    ["scope", "NETWORK"],
    ["line", "line-1"],
    ["line", { id: "line-1" }],
    ["direction", { name: "x" }],
    ["tripId", 4],
    ["serviceDate", "tomorrow"],
    ["serviceDate", 20261203],
    ["departureAt", "late"],
    ["stops", undefined],
    ["stops", ["me"]],
    ["periodStart", "now"],
    ["periodEnd", undefined],
    ["delayMinutes", "15"],
    ["notice", {}],
    ["because", "line"],
    ["because", [1]],
    ["receivedAt", ""],
    ["read", "no"],
  ])("refuses a notification whose %s is %s", async (field, value) => {
    fetchMock.mockResolvedValue(answer(200, { notifications: [{ ...notification, [field]: value }], more: false }));

    expect(await listNotifications("t")).toEqual({ kind: "unavailable" });
  });

  it.each([
    ["without `more`", { notifications: [] }],
    ["without a list", { more: false }],
    ["that is only a list", [notification]],
  ])("refuses a page %s", async (_case, body) => {
    fetchMock.mockResolvedValue(answer(200, body));

    expect(await listNotifications("t")).toEqual({ kind: "unavailable" });
  });

  it("maps a refusal to its code", async () => {
    fetchMock.mockResolvedValue(answer(400, { code: "VALIDATION_FAILED", message: "No.", correlationId: "c-1" }));

    expect(await listNotifications("t", "0")).toEqual({ kind: "refused", code: "VALIDATION_FAILED" });
  });

  const operations: [string, () => Promise<unknown>, number][] = [
    ["listing", () => listNotifications("t"), 5000],
    ["marking", () => markRead("t", [1]), 5000],
    ["counting", () => countUnread("t"), 1500],
  ];

  describe.each(operations)("%s", (_name, run, limit) => {
    it("maps 401 to an ended session and 403 to not allowed", async () => {
      fetchMock.mockResolvedValueOnce(answer(401, { code: "UNAUTHENTICATED" }));
      expect(await run()).toEqual({ kind: "unauthenticated" });
      fetchMock.mockResolvedValueOnce(answer(403, { code: "FORBIDDEN" }));
      expect(await run()).toEqual({ kind: "forbidden" });
    });

    it.each([
      ["a network failure", () => Promise.reject(new TypeError("fetch failed"))],
      ["a timeout", () => Promise.reject(new DOMException("late", "TimeoutError"))],
      ["a 503", () => Promise.resolve(answer(503, { code: "SERVICE_UNAVAILABLE" }))],
      ["a success that is not of the contract", () => Promise.resolve(answer(200, { hello: "world" }))],
      ["another success", () => Promise.resolve(answer(202, { unread: 1, notifications: [], more: false }))],
    ])("is unavailable after %s, and is not repeated", async (_case, result) => {
      fetchMock.mockImplementation(result);

      expect(await run()).toEqual({ kind: "unavailable" });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it(`has ${limit} ms`, async () => {
      const timeout = vi.spyOn(AbortSignal, "timeout");
      fetchMock.mockRejectedValue(new TypeError("fetch failed"));
      await run();

      expect(timeout.mock.calls).toEqual([[limit]]);
    });
  });
});
