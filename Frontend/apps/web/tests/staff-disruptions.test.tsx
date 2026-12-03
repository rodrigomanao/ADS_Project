// Feature 004 T017: the staff pages of disruptions (FR-001 to FR-011, FR-021; P-09).
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getLineStops, getLineTimetable, getLines } from "../lib/core-api";
import { clearTimetableCache } from "../lib/timetable-cache";

const redirect = vi.fn((url: string) => {
  throw Object.assign(new Error("redirect"), { digest: `NEXT_REDIRECT;replace;${url};307;` });
});
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  redirect: (url: string) => redirect(url),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (path: string) => revalidatePath(path) }));

let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "metro_session" && cookieToken ? { name, value: cookieToken } : undefined),
  }),
}));
vi.mock("../lib/core-api", async (original) => ({
  ...(await original<typeof import("../lib/core-api")>()),
  getLines: vi.fn(),
  getLineStops: vi.fn(),
  getLineTimetable: vi.fn(),
}));

import { GET } from "../app/api/staff/trips/route";
import { closeAction, recordAction } from "../app/staff/disruptions/actions";
import { DisruptionForm } from "../app/staff/disruptions/DisruptionForm";
import DisruptionsPage from "../app/staff/disruptions/page";
import { initialCreateState } from "../app/staff/disruptions/state";
import StaffPage from "../app/staff/page";

const REQUEST_ID = "0f6a1c52-7d0b-4d0e-8a55-3f1d8a3c9b11";
const ID = "9b2f7c1e-54a3-4f0b-9a0e-6f2b1d7c8e40";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const token = (profile: "STAFF" | "PASSENGER" = "STAFF") =>
  [encode({ alg: "RS256" }), encode({ sub: "a", profile, exp: Math.floor(Date.now() / 1000) + 3600 }), "sig"].join(".");
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const stop = (stopId: string, name: string, scheduledTime = "08:00", dayOffset = 0) => ({ stopId, name, scheduledTime, dayOffset });

const stored = {
  disruptionId: ID,
  type: "DELAY",
  scope: "LINE",
  lineId: "line-1",
  tripId: null,
  serviceDate: null,
  stopId: null,
  periodStart: "2026-07-03T09:00:00Z",
  periodEnd: "2026-07-03T11:00:00Z",
  delayMinutes: 10,
  affectedStopIds: [] as string[],
  notice: null as string | null,
  state: "ACTIVE",
  createdBy: "Ana Staff",
  createdAt: "2026-07-03T08:40:00Z",
  closedBy: null as string | null,
  closedAt: null as string | null,
};

const lines = [
  { lineId: "line-1", designation: "República – Serpins", stops: [{ stopId: "re", name: "República" }, { stopId: "me", name: "Mercado" }] },
  { lineId: "line-2", designation: "Coimbra-B – Serpins", stops: [{ stopId: "cb", name: "Coimbra-B" }, { stopId: "me", name: "Mercado" }] },
];

const fetchMock = vi.fn();

beforeEach(() => {
  cookieToken = token();
  clearTimetableCache();
  fetchMock.mockReset();
  revalidatePath.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(getLines).mockResolvedValue({
    kind: "success",
    data: lines.map((line) => ({
      lineId: line.lineId,
      designation: line.designation,
      directions: ["outbound", "return"].map((directionId) => ({ directionId, originLabel: "A", destinationLabel: "B" })),
    })),
  });
  vi.mocked(getLineStops).mockImplementation(async (lineId, directionId) => ({
    kind: "success",
    data: { lineId, directionId, stops: lines.find((line) => line.lineId === lineId)!.stops },
  }));
  vi.mocked(getLineTimetable).mockImplementation(async (lineId, directionId, serviceDayType) => ({
    kind: "success",
    data: {
      lineId,
      directionId,
      serviceDayType,
      source: null,
      trips: [
        { tripId: `${directionId}-late`, stops: [stop("re", "República", "23:50"), stop("me", "Mercado", "00:10", 1)] },
        { tripId: `${directionId}-early`, stops: [stop("re", "República", "07:10"), stop("me", "Mercado", "07:20")] },
      ],
    },
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function formData(values: Record<string, string | string[]>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) for (const item of [value].flat()) data.append(name, item);
  return data;
}

const lineDelay = {
  type: "DELAY",
  scope: "LINE",
  lineId: "line-1",
  periodStart: "2026-12-03T10:00",
  periodEnd: "2026-12-03T12:00",
  delayMinutes: "10",
  notice: "",
};
const sent = () => JSON.parse((fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string);

describe("recording (server action)", () => {
  it("sends only what belongs to the type and scope, and gives a new key after a success", async () => {
    fetchMock.mockResolvedValue(json(201, stored));

    const state = await recordAction(initialCreateState(REQUEST_ID), formData({ ...lineDelay, tripId: "t", stopId: "s", affectedStopIds: ["re"] }));

    expect(sent()).toEqual({
      requestId: REQUEST_ID,
      type: "DELAY",
      scope: "LINE",
      lineId: "line-1",
      periodStart: "2026-12-03T10:00",
      periodEnd: "2026-12-03T12:00",
      delayMinutes: 10,
    });
    expect(state.outcome).toBe("created");
    expect(state.requestId).toMatch(UUID);
    expect(state.requestId).not.toBe(REQUEST_ID);
    expect(revalidatePath).toHaveBeenCalledWith("/staff/disruptions");
  });

  it("builds the other types and scopes", async () => {
    const body = async (values: Record<string, string | string[]>) => {
      fetchMock.mockReset().mockResolvedValue(json(201, stored));
      await recordAction(initialCreateState(REQUEST_ID), formData(values));
      return sent();
    };
    expect(await body({ ...lineDelay, type: "CANCELLATION", scope: "TRIP", tripId: "t", serviceDate: "2026-12-03", notice: "No driver." })).toEqual({
      requestId: REQUEST_ID, type: "CANCELLATION", scope: "TRIP", tripId: "t", serviceDate: "2026-12-03", notice: "No driver.",
    });
    expect(await body({ ...lineDelay, type: "DIVERSION", affectedStopIds: ["re", "me"], notice: "Works." })).toEqual({
      requestId: REQUEST_ID, type: "DIVERSION", scope: "LINE", lineId: "line-1", periodStart: "2026-12-03T10:00",
      periodEnd: "2026-12-03T12:00", affectedStopIds: ["re", "me"], notice: "Works.",
    });
    expect(await body({ ...lineDelay, type: "STOP", scope: "LINE", stopId: "me" })).toEqual({
      requestId: REQUEST_ID, type: "STOP", scope: "STOP", stopId: "me", periodStart: "2026-12-03T10:00", periodEnd: "2026-12-03T12:00",
    });
  });

  it.each(["5.5", "many", "-1"])("lets core judge the delay %s", async (delayMinutes) => {
    fetchMock.mockResolvedValue(json(400, { code: "VALIDATION_FAILED", fieldErrors: [{ field: "delayMinutes", message: "has an invalid value" }] }));
    const state = await recordAction(initialCreateState(REQUEST_ID), formData({ ...lineDelay, delayMinutes }));
    expect(String(sent().delayMinutes)).toBe(delayMinutes);
    expect(state).toMatchObject({ outcome: "invalid", requestId: REQUEST_ID, fieldErrors: { delayMinutes: "Delay has an invalid value." } });
  });

  it("keeps the key and says so when the answer was lost", async () => {
    fetchMock.mockRejectedValue(new Error("ECONNRESET"));
    const state = await recordAction(initialCreateState(REQUEST_ID), formData(lineDelay));
    expect(state).toMatchObject({ outcome: "unknown", requestId: REQUEST_ID });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("gives a new key after a key used with other content, and after a repetition", async () => {
    fetchMock.mockResolvedValueOnce(json(409, { code: "DISRUPTION_REQUEST_REUSED" }));
    const reused = await recordAction(initialCreateState(REQUEST_ID), formData(lineDelay));
    expect(reused.outcome).toBe("reused");
    expect(reused.requestId).not.toBe(REQUEST_ID);
    fetchMock.mockResolvedValueOnce(json(200, stored));
    const repeated = await recordAction(initialCreateState(REQUEST_ID), formData(lineDelay));
    expect(repeated.outcome).toBe("repeated");
    expect(repeated.requestId).not.toBe(REQUEST_ID);
  });

  it("sends an ended session to sign in", async () => {
    fetchMock.mockResolvedValue(json(401, {}));
    await expect(recordAction(initialCreateState(REQUEST_ID), formData(lineDelay))).rejects.toMatchObject({
      digest: expect.stringContaining("/api/session/expired"),
    });
  });
});

describe("closing (server action)", () => {
  it("closes by identifier and refreshes the list", async () => {
    fetchMock.mockResolvedValue(json(200, { ...stored, state: "CLOSED", closedBy: "Rui", closedAt: "2026-07-03T09:30:00Z" }));
    const state = await closeAction({ outcome: "idle" }, formData({ disruptionId: ID }));
    expect(state.outcome).toBe("closed");
    expect(revalidatePath).toHaveBeenCalledWith("/staff/disruptions");
  });

  it("says when it ended, when it is unknown and when core does not answer", async () => {
    fetchMock.mockResolvedValueOnce(json(409, { code: "DISRUPTION_ENDED" }));
    expect((await closeAction({ outcome: "idle" }, formData({ disruptionId: ID }))).outcome).toBe("ended");
    fetchMock.mockResolvedValueOnce(json(404, { code: "DISRUPTION_NOT_FOUND" }));
    expect((await closeAction({ outcome: "idle" }, formData({ disruptionId: ID }))).outcome).toBe("not-found");
    fetchMock.mockRejectedValueOnce(new Error("ECONNREFUSED"));
    expect((await closeAction({ outcome: "idle" }, formData({ disruptionId: ID }))).outcome).toBe("unknown");
  });

  it("does not send something that is not an identifier", async () => {
    expect((await closeAction({ outcome: "idle" }, formData({ disruptionId: ".." }))).outcome).toBe("not-found");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("form", () => {
  const show = () => render(<DisruptionForm lines={lines} today="2026-12-03" requestId={REQUEST_ID} />);
  const choose = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  const change = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  // The redesigned form (2026-12-03): lines are radio buttons, days come from the site's calendar and times from
  // 24-hour fields; the start and end days default to today.
  const present: Record<string, () => HTMLElement | null> = {
    Line: () => screen.queryByRole("radiogroup", { name: "Line" }),
    "Service day": () => screen.queryByRole("button", { name: /^Service day/ }),
    Trip: () => screen.queryByLabelText("Trip"),
    Stop: () => screen.queryByLabelText("Stop"),
    Start: () => screen.queryByLabelText("Start time"),
    End: () => screen.queryByLabelText("End time"),
    "Delay (minutes)": () => screen.queryByLabelText("Delay (minutes)"),
    Notice: () => screen.queryByLabelText("Notice"),
  };
  const fields = () => Object.keys(present).filter((label) => present[label]());
  const pickLine = (designation: string) => fireEvent.click(screen.getByRole("radio", { name: designation }));
  const pickDay = (field: string, day: string) => {
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${field}`) }));
    fireEvent.click(screen.getByRole("button", { name: day }));
  };
  const fillLineDelay = () => {
    pickLine("República – Serpins");
    change("Start time", "10:00");
    change("End time", "12:00");
    change("Delay (minutes)", "10");
    change("Notice", "Works.");
  };

  it("shows the fields of each type and scope", async () => {
    fetchMock.mockImplementation(async () => json(200, { trips: [] }));
    show();
    expect(fields()).toEqual(["Line", "Start", "End", "Delay (minutes)", "Notice"]);
    choose("Cancellation");
    expect(fields()).toEqual(["Line", "Start", "End", "Notice"]);
    choose("Trip");
    expect(fields()).toEqual(["Line", "Service day", "Trip", "Notice"]);
    choose("Delay");
    expect(fields()).toEqual(["Line", "Service day", "Trip", "Delay (minutes)", "Notice"]);
    choose("Stop not served");
    expect(fields()).toEqual(["Stop", "Start", "End", "Notice"]);
    expect(screen.queryByRole("group", { name: "Applies to" })).toBeNull();
    choose("Diversion");
    choose("Line");
    pickLine("República – Serpins");
    expect(within(screen.getByRole("group", { name: "Affected stops" })).getAllByRole("checkbox")).toHaveLength(2);
    expect(screen.getByLabelText("Notice")).toHaveAttribute("maxlength", "500");
  });

  it("offers the trips of the line and day, and says when they cannot be known", async () => {
    fetchMock.mockResolvedValueOnce(
      json(200, { trips: [{ tripId: "t-1", departure: "07:10", origin: "República", destination: "Serpins", stops: [{ stopId: "re", name: "República" }] }] }),
    );
    show();
    choose("Cancellation");
    choose("Trip");
    pickLine("República – Serpins");

    expect(await screen.findByRole("option", { name: /07:10 República → Serpins/ })).toBeInTheDocument();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/staff/trips?lineId=line-1&serviceDate=2026-12-03");

    choose("Diversion");
    change("Trip", "t-1");
    expect(within(screen.getByRole("group", { name: "Affected stops" })).getAllByRole("checkbox")).toHaveLength(1);

    fetchMock.mockResolvedValueOnce(json(503, {}));
    pickDay("Service day", "Friday, 4 December 2026");
    expect(await screen.findByText(/trips are temporarily unavailable/i)).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /07:10/ })).toBeNull();

    fetchMock.mockResolvedValueOnce(json(200, { trips: [] }));
    pickDay("Service day", "Saturday, 5 December 2026");
    expect(await screen.findByText(/no trips on this day/i)).toBeInTheDocument();
  });

  it("puts each error next to its field and keeps the values", async () => {
    fetchMock.mockResolvedValue(
      json(400, { code: "VALIDATION_FAILED", fieldErrors: [{ field: "periodEnd", message: "must be after the start" }, { field: "requestId", message: "is required" }] }),
    );
    show();
    fillLineDelay();
    choose("Record disruption");

    expect(await screen.findByText("End must be after the start.")).toBeInTheDocument();
    expect(screen.getByLabelText("End time")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("End time")).toHaveAccessibleDescription("End must be after the start.");
    expect(screen.getByRole("alert")).toHaveTextContent(/nothing was recorded/i);
    expect(screen.getByRole("alert")).toHaveTextContent("Request is required.");
    expect(screen.getByRole("radio", { name: "República – Serpins" })).toBeChecked();
    expect(screen.getByLabelText("Delay (minutes)")).toHaveValue("10");
    expect(screen.getByLabelText("Notice")).toHaveValue("Works.");
    expect(screen.getByLabelText("Start time")).toHaveValue("10:00");
    expect(screen.getByRole("button", { name: /^Start day/ })).toHaveTextContent("Thu, 3 Dec 2026");
  });

  it("keeps the key after a lost answer, so trying again cannot record twice, and empties after the success", async () => {
    fetchMock.mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce(json(200, stored)).mockResolvedValueOnce(json(201, stored));
    show();
    fillLineDelay();
    choose("Record disruption");
    expect(await screen.findByRole("alert")).toHaveTextContent(/may or may not have been recorded/i);
    expect(screen.getByLabelText("Notice")).toHaveValue("Works.");

    choose("Record disruption");
    expect(await screen.findByRole("status")).toHaveTextContent(/already been recorded/i);
    expect(screen.getByLabelText("Notice")).toHaveValue("");

    fillLineDelay();
    choose("Record disruption");
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/was recorded/i));
    const keys = fetchMock.mock.calls.map((call) => JSON.parse((call as [string, RequestInit])[1].body as string).requestId);
    expect(keys[0]).toBe(REQUEST_ID);
    expect(keys[1]).toBe(REQUEST_ID);
    expect(keys[2]).not.toBe(REQUEST_ID);
  });

  it("keeps the key and the values when the answer is lost on the way to the browser", async () => {
    fetchMock.mockImplementation(async () => json(201, stored));
    // The call of the browser to this server fails after core recorded.
    revalidatePath.mockImplementationOnce(() => {
      throw new TypeError("Failed to fetch");
    });
    show();
    fillLineDelay();
    fireEvent.click(screen.getByRole("button", { name: "Record disruption" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("may or may not have been recorded");
    // The page guard answers an ended session in the same way; another tab keeps the values and the key.
    expect(screen.getByRole("link", { name: /sign in/i })).toHaveAttribute("target", "_blank");
    expect(screen.getByLabelText("Notice")).toHaveValue("Works.");
    fireEvent.click(screen.getByRole("button", { name: "Record disruption" }));
    expect(await screen.findByRole("status")).toBeInTheDocument();
    const keys = fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).requestId);
    expect(keys).toEqual([REQUEST_ID, REQUEST_ID]);
  });

  it("explains a key used with other content and keeps the values", async () => {
    fetchMock.mockResolvedValue(json(409, { code: "DISRUPTION_REQUEST_REUSED" }));
    show();
    fillLineDelay();
    choose("Record disruption");

    expect(await screen.findByRole("alert")).toHaveTextContent(/your earlier version was recorded/i);
    expect(screen.getByLabelText("Notice")).toHaveValue("Works.");
  });

  it("does not need crypto.randomUUID in the browser", async () => {
    const { readFile } = await import("node:fs/promises");
    for (const file of ["DisruptionForm.tsx", "CloseForm.tsx", "state.ts"]) {
      expect(await readFile(`app/staff/disruptions/${file}`, "utf8")).not.toContain("randomUUID");
    }
  });
});

describe("page", () => {
  const list = (disruptions: unknown, status = 200) => fetchMock.mockImplementation(async () => json(status, disruptions));

  it("lists every state with period, notice as text, author and closure", async () => {
    list([
      { ...stored, disruptionId: "a", state: "UPCOMING", type: "DIVERSION", delayMinutes: null, affectedStopIds: ["me"], notice: "<b>Works</b>" },
      { ...stored, disruptionId: "b" },
      { ...stored, disruptionId: "c", state: "CLOSED", closedBy: "Rui Staff", closedAt: "2026-07-03T09:30:00Z" },
      { ...stored, disruptionId: "d", state: "ENDED", type: "STOP", scope: "STOP", lineId: null, stopId: "cb", delayMinutes: null },
      {
        ...stored, disruptionId: "e", type: "CANCELLATION", scope: "TRIP", tripId: "t-9", serviceDate: "2026-07-03", delayMinutes: null,
      },
    ]);
    render(await DisruptionsPage());

    const items = within(screen.getByRole("list", { name: "Recorded disruptions" })).getAllByRole("listitem", { name: /./ });
    expect(items).toHaveLength(5);
    expect(items[0]).toHaveTextContent("Upcoming");
    expect(items[0]).toHaveTextContent("<b>Works</b>");
    expect(items[0].querySelector("b")).toBeNull();
    expect(items[0]).toHaveTextContent("Mercado");
    expect(items[1]).toHaveTextContent("Active");
    expect(items[1]).toHaveTextContent("República – Serpins");
    expect(items[1]).toHaveTextContent("10 minutes");
    expect(items[1]).toHaveTextContent("3 Jul 2026, 10:00");
    expect(items[1]).toHaveTextContent("3 Jul 2026, 12:00");
    expect(items[1]).toHaveTextContent("Recorded by Ana Staff on 3 Jul 2026, 09:40");
    expect(items[2]).toHaveTextContent("Closed by Rui Staff on 3 Jul 2026, 10:30");
    expect(items[3]).toHaveTextContent("Ended");
    expect(items[3]).toHaveTextContent("Coimbra-B");
    expect(items[4]).toHaveTextContent("t-9");
    expect(items.map((item) => within(item).queryAllByRole("button", { name: /^Close/ }).length)).toEqual([1, 1, 0, 0, 1]);
    expect(screen.getByRole("button", { name: "Record disruption" })).toBeInTheDocument();
  });

  it("closes from the list and shows the refusal of an ended one", async () => {
    fetchMock.mockResolvedValueOnce(json(200, [stored])).mockResolvedValueOnce(json(409, { code: "DISRUPTION_ENDED" }));
    render(await DisruptionsPage());

    fireEvent.click(screen.getByRole("button", { name: /^Close/ }));

    expect(await screen.findByText(/already ended/i)).toBeInTheDocument();
    expect((fetchMock.mock.calls[1] as [string])[0]).toContain(`/api/v1/disruptions/${ID}/closure`);
  });

  it("keeps the page when the answer to a closure is lost on the way to the browser", async () => {
    list([stored]);
    render(await DisruptionsPage());
    revalidatePath.mockImplementationOnce(() => {
      throw new TypeError("Failed to fetch");
    });
    fireEvent.click(screen.getByRole("button", { name: /^Close/ }));

    expect(await screen.findByText(/Trying again is safe/)).toHaveTextContent(/sign in/i);
    expect(screen.getByRole("button", { name: /^Close/ })).toBeEnabled();
  });

  it("says that there are none", async () => {
    list([]);
    render(await DisruptionsPage());
    expect(screen.getByText(/no disruptions recorded/i)).toBeInTheDocument();
  });

  it("gives each page its own key", async () => {
    list([]);
    const keys = new Set<string>();
    for (let i = 0; i < 2; i++) {
      const { container, unmount } = render(await DisruptionsPage());
      keys.add(container.querySelector("form")!.getAttribute("data-request-id")!);
      unmount();
    }
    expect(keys.size).toBe(2);
    for (const key of keys) expect(key).toMatch(UUID);
  });

  it("says when the list cannot be read, and keeps the form", async () => {
    list({}, 503);
    render(await DisruptionsPage());
    expect(screen.getByRole("alert")).toHaveTextContent(/recorded disruptions are temporarily unavailable/i);
    expect(screen.getByRole("button", { name: "Record disruption" })).toBeInTheDocument();
  });

  it("says when the network cannot be read, and keeps the list", async () => {
    vi.mocked(getLines).mockResolvedValue({ kind: "unavailable" });
    list([stored]);
    render(await DisruptionsPage());
    expect(screen.getByText(/lines and stops are temporarily unavailable/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Record disruption" })).toBeNull();
    expect(screen.getByRole("button", { name: /^Close/ })).toBeInTheDocument();
  });

  it("is linked from the staff area", async () => {
    cookieToken = undefined; // Without a session the page asks no service for its live facts.
    render(await StaffPage());
    expect(screen.getByRole("link", { name: "Disruptions" })).toHaveAttribute("href", "/staff/disruptions");
  });
});

describe("GET /api/staff/trips", () => {
  const ask = (query: string) => GET(new Request(`http://localhost/api/staff/trips?${query}`));
  const query = "lineId=line-1&serviceDate=2026-12-05";

  it("refuses visitors and passengers", async () => {
    cookieToken = undefined;
    expect((await ask(query)).status).toBe(401);
    cookieToken = token("PASSENGER");
    expect((await ask(query)).status).toBe(403);
    expect(vi.mocked(getLineTimetable)).not.toHaveBeenCalled();
  });

  it("lists the trips of both directions by departure, for the category of the day", async () => {
    const response = await ask(query);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = await response.json();
    expect(body.trips.map((trip: { tripId: string }) => trip.tripId)).toEqual(["outbound-early", "return-early", "outbound-late", "return-late"]);
    expect(body.trips[0]).toEqual({
      tripId: "outbound-early",
      departure: "07:10",
      origin: "República",
      destination: "Mercado",
      stops: [{ stopId: "re", name: "República" }, { stopId: "me", name: "Mercado" }],
    });
    expect(vi.mocked(getLineTimetable).mock.calls.map((call) => call[2])).toEqual(["SATURDAY", "SATURDAY"]);
  });

  it("answers 400, 404 and 503 as such", async () => {
    for (const bad of ["serviceDate=2026-12-05", "lineId=line-1", "lineId=line-1&serviceDate=5-12-2026", "lineId=line-1&serviceDate=2026-02-30"]) {
      expect((await ask(bad)).status).toBe(400);
    }
    expect((await ask("lineId=line-9&serviceDate=2026-12-05")).status).toBe(404);
    vi.mocked(getLineTimetable).mockResolvedValueOnce({ kind: "unavailable" });
    expect((await ask(query)).status).toBe(503);
    clearTimetableCache();
    vi.mocked(getLines).mockResolvedValue({ kind: "unavailable" });
    expect((await ask(query)).status).toBe(503);
  });
});
