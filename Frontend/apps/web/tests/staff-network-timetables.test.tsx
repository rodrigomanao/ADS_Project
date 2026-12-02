// Feature 003 T019: staff network and timetable maintenance (US3; RF-18, Q-05, Q-06).
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Like Next.js, the redirect error carries a NEXT_REDIRECT digest, which the actions let through.
const redirect = vi.fn((url: string) => {
  throw Object.assign(new Error(`NEXT_REDIRECT ${url}`), { digest: `NEXT_REDIRECT;replace;${url};307;` });
});
vi.mock("next/navigation", () => ({ redirect: (url: string) => redirect(url) }));

let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "metro_session" && cookieToken ? { name, value: cookieToken } : undefined),
  }),
}));

import { saveStopSequence } from "../app/staff/network/actions";
import { StopSequenceForm } from "../app/staff/network/StopSequenceForm";
import type { MaintainedLine } from "../app/staff/maintenance-data";
import { saveTimetable } from "../app/staff/timetables/actions";
import { TimetableForm } from "../app/staff/timetables/TimetableForm";
import { gridFromTimetable, nextDay, shiftTrip, tripsFromGrid } from "../lib/staff-maintenance";

function staffToken(): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  return [encode({ alg: "RS256" }), encode({ sub: "s", profile: "STAFF", iat: now, exp: now + 3600 }), "sig"].join(".");
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const STOPS = [
  { stopId: "stop-a", name: "Alpha" },
  { stopId: "stop-b", name: "Bravo" },
  { stopId: "stop-c", name: "Charlie" },
];

const LINES: MaintainedLine[] = [
  {
    lineId: "line-1",
    designation: "Line 1",
    directions: [
      { directionId: "outbound", label: "Alpha → Charlie", stops: STOPS },
      { directionId: "return", label: "Charlie → Alpha", stops: [...STOPS].reverse() },
    ],
  },
];

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  redirect.mockClear();
  cookieToken = staffToken();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("timetable grid", () => {
  it("turns rows into trips, skipping empty cells and detecting midnight", () => {
    const parsed = tripsFromGrid(
      [{ times: ["07:00", "", "07:20"] }, { times: ["23:50", "23:58", "00:10"] }, { times: ["", "", ""] }],
      STOPS,
    );
    expect(parsed).toEqual({
      kind: "ok",
      trips: [
        {
          stops: [
            { stopId: "stop-a", scheduledTime: "07:00", dayOffset: 0 },
            { stopId: "stop-c", scheduledTime: "07:20", dayOffset: 0 },
          ],
        },
        {
          stops: [
            { stopId: "stop-a", scheduledTime: "23:50", dayOffset: 0 },
            { stopId: "stop-b", scheduledTime: "23:58", dayOffset: 0 },
            { stopId: "stop-c", scheduledTime: "00:10", dayOffset: 1 },
          ],
        },
      ],
    });
  });

  it("refuses a time earlier than the stop before it, naming the trip and stop", () => {
    expect(tripsFromGrid([{ times: ["07:30", "07:10", ""] }], STOPS)).toEqual({
      kind: "error",
      message: "Trip 1: Bravo (07:10) is earlier than the stop before it.",
    });
  });

  it("opens a published timetable as rows and keeps trips that start after midnight", () => {
    const grid = gridFromTimetable(
      {
        lineId: "line-1",
        directionId: "outbound",
        serviceDayType: "WEEKDAY",
        trips: [
          { tripId: "t-1", stops: [{ stopId: "stop-a", name: "Alpha", scheduledTime: "23:50", dayOffset: 0 }, { stopId: "stop-c", name: "Charlie", scheduledTime: "00:10", dayOffset: 1 }] },
          { tripId: "t-2", stops: [{ stopId: "stop-b", name: "Bravo", scheduledTime: "00:30", dayOffset: 1 }] },
        ],
      },
      STOPS,
    );
    expect(grid).toEqual([{ times: ["23:50", "", "00:10"] }, { times: ["", "00:30", ""], startsNextDay: true }]);
    expect(tripsFromGrid(grid, STOPS)).toMatchObject({ kind: "ok", trips: [{}, { stops: [{ dayOffset: 1 }] }] });
  });

  it("copies a trip later, wrapping past midnight", () => {
    expect(shiftTrip({ times: ["23:40", "", "23:55"] }, 30)).toEqual({ times: ["00:10", "", "00:25"] });
  });

  it("gives the day after a date, across a month end", () => {
    expect(nextDay("2026-12-31")).toBe("2027-01-01");
  });
});

describe("saveStopSequence", () => {
  it("sends existing and new stops to core as the signed-in staff member", async () => {
    fetchMock.mockResolvedValue(json(200, { lineId: "line-1", directionId: "outbound", stops: STOPS }));

    const state = await saveStopSequence(
      { kind: "idle" },
      form({
        lineId: "line-1",
        directionId: "outbound",
        stops: JSON.stringify([{ stopId: "stop-a" }, { name: " Paço do Conde " }, { stopId: "stop-c" }]),
      }),
    );

    expect(state).toEqual({ kind: "saved", lineId: "line-1", directionId: "outbound", stops: STOPS });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v2\/staff\/lines\/line-1\/directions\/outbound\/stops$/);
    expect(init.method).toBe("PUT");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${cookieToken}`);
    expect(JSON.parse(String(init.body))).toEqual({
      stops: [{ stopId: "stop-a" }, { name: "Paço do Conde" }, { stopId: "stop-c" }],
    });
  });

  it("does not call core with an empty or unreadable sequence", async () => {
    expect(await saveStopSequence({ kind: "idle" }, form({ lineId: "l", directionId: "d", stops: "[]" }))).toMatchObject({ kind: "refused" });
    expect(await saveStopSequence({ kind: "idle" }, form({ lineId: "l", directionId: "d", stops: "x" }))).toMatchObject({ kind: "refused" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows core's reason when the change is refused", async () => {
    fetchMock.mockResolvedValue(
      json(409, { code: "STOP_SEQUENCE_IN_USE", message: "Published timetables use stops at positions this change would move or remove." }),
    );
    const state = await saveStopSequence({ kind: "idle" }, form({ lineId: "line-1", directionId: "outbound", stops: JSON.stringify([{ stopId: "stop-b" }]) }));
    expect(state).toEqual({
      kind: "refused",
      message: "Published timetables use stops at positions this change would move or remove.",
    });
  });

  it("tells a passenger the operation is not allowed, and reports an unreachable core as unavailable", async () => {
    fetchMock.mockResolvedValueOnce(json(403, { code: "FORBIDDEN", message: "x" }));
    expect(await saveStopSequence({ kind: "idle" }, form({ lineId: "l", directionId: "d", stops: JSON.stringify([{ stopId: "s" }]) }))).toEqual({
      kind: "refused",
      message: "This operation is not allowed for your profile.",
    });

    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await saveStopSequence({ kind: "idle" }, form({ lineId: "l", directionId: "d", stops: JSON.stringify([{ stopId: "s" }]) }))).toMatchObject({
      kind: "refused",
      message: expect.stringContaining("temporarily unavailable"),
    });
  });

  it("sends a visitor without a session to sign in again", async () => {
    cookieToken = undefined;
    await expect(saveStopSequence({ kind: "idle" }, form({ lineId: "l", directionId: "d", stops: JSON.stringify([{ stopId: "s" }]) }))).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("saveTimetable", () => {
  const fields = {
    lineId: "line-1",
    directionId: "outbound",
    serviceDayType: "WEEKDAY",
    effectiveFrom: "2026-12-10",
    trips: JSON.stringify([{ times: ["07:00", "07:10", "07:20"] }]),
  };

  function answerStopsThen(save: Response) {
    fetchMock.mockImplementation(async (url: string) =>
      url.includes("/api/v2/staff/") ? save : json(200, { lineId: "line-1", directionId: "outbound", stops: STOPS }),
    );
  }

  it("saves a new version with its trips and no source", async () => {
    answerStopsThen(json(201, { timetableVersionId: "staff-v1", lineId: "line-1", directionId: "outbound", serviceDayType: "WEEKDAY", effectiveFrom: "2026-12-10" }));

    const state = await saveTimetable({ kind: "idle" }, form(fields));

    expect(state).toEqual({ kind: "saved", timetableVersionId: "staff-v1", effectiveFrom: "2026-12-10", trips: 1 });
    const call = fetchMock.mock.calls.find(([url]) => String(url).includes("/api/v2/staff/")) as [string, RequestInit];
    expect(call[0]).toMatch(/\/api\/v2\/staff\/lines\/line-1\/directions\/outbound\/timetables\/WEEKDAY$/);
    expect(call[1].method).toBe("PUT");
    expect(JSON.parse(String(call[1].body))).toEqual({
      effectiveFrom: "2026-12-10",
      trips: [
        {
          stops: [
            { stopId: "stop-a", scheduledTime: "07:00", dayOffset: 0 },
            { stopId: "stop-b", scheduledTime: "07:10", dayOffset: 0 },
            { stopId: "stop-c", scheduledTime: "07:20", dayOffset: 0 },
          ],
        },
      ],
    });
  });

  it("shows why core refused a same-day change (Q-06)", async () => {
    answerStopsThen(
      json(400, {
        code: "EFFECTIVE_DATE_NOT_FUTURE",
        message: "A timetable change must start on a later service day; same-day changes are disruptions.",
      }),
    );
    expect(await saveTimetable({ kind: "idle" }, form(fields))).toEqual({
      kind: "refused",
      message: "A timetable change must start on a later service day; same-day changes are disruptions.",
    });
  });

  it("does not call core when the trips or the date are incomplete", async () => {
    answerStopsThen(json(201, {}));
    expect(await saveTimetable({ kind: "idle" }, form({ ...fields, trips: JSON.stringify([{ times: ["07:30", "07:10", ""] }]) }))).toMatchObject({ kind: "refused" });
    expect(await saveTimetable({ kind: "idle" }, form({ ...fields, effectiveFrom: "" }))).toEqual({
      kind: "refused",
      message: "Choose the date the timetable applies from.",
    });
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/api/v2/staff/"))).toBe(false);
  });
});

describe("staff maintenance forms", () => {
  it("shows the chosen direction's stops in order and follows a direction change", () => {
    render(<StopSequenceForm lines={LINES} />);
    const names = () => within(screen.getByRole("list", { name: "Stops in travel order" })).getAllByRole("textbox").map((input) => (input as HTMLInputElement).value);
    expect(names()).toEqual(["Alpha", "Bravo", "Charlie"]);

    fireEvent.change(screen.getByLabelText("Direction"), { target: { value: "return" } });
    expect(names()).toEqual(["Charlie", "Bravo", "Alpha"]);
    expect(screen.queryByText(/not saved yet/)).toBeNull();
    expect(screen.getByRole("button", { name: "Save stop sequence" })).toBeDisabled();
  });

  it("adds a new stop at a position, moves and removes stops, and sends them in order", () => {
    const { container } = render(<StopSequenceForm lines={LINES} />);
    const sent = () => JSON.parse((container.querySelector('input[name="stops"]') as HTMLInputElement).value);

    fireEvent.change(screen.getByLabelText("Name of the new stop"), { target: { value: "Delta" } });
    fireEvent.change(screen.getByLabelText("Position (empty: at the end)"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to the list" }));
    expect(sent()).toEqual([{ stopId: "stop-a" }, { name: "Delta" }, { stopId: "stop-b" }, { stopId: "stop-c" }]);
    expect(screen.getByText(/not saved yet/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save stop sequence" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Move Charlie up" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove Alpha" }));
    expect(sent()).toEqual([{ name: "Delta" }, { stopId: "stop-c" }, { stopId: "stop-b" }]);

    fireEvent.change(screen.getByLabelText("Stop"), { target: { value: "stop-a" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to the list" }));
    expect(sent()).toEqual([{ name: "Delta" }, { stopId: "stop-c" }, { stopId: "stop-b" }, { stopId: "stop-a" }]);
  });

  it("opens today's timetable as a grid, adds a trip later and only allows dates after today", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.includes("/timetables")
        ? json(200, {
            lineId: "line-1",
            directionId: "outbound",
            serviceDayType: "WEEKDAY",
            trips: [{ tripId: "t-1", stops: [{ stopId: "stop-a", name: "Alpha", scheduledTime: "07:00", dayOffset: 0 }, { stopId: "stop-c", name: "Charlie", scheduledTime: "07:20", dayOffset: 0 }] }],
          })
        : json(200, { lineId: "line-1", directionId: "outbound", stops: STOPS }),
    );
    const { container } = render(<TimetableForm lines={LINES} firstAllowedDate="2026-12-03" />);

    expect(await screen.findByLabelText("Trip 1, Alpha")).toHaveValue("07:00");
    expect(screen.getByLabelText("Trip 1, Bravo")).toHaveValue("");
    expect(screen.getByRole("columnheader", { name: "Charlie" })).toBeInTheDocument();
    const date = screen.getByLabelText("Applies from") as HTMLInputElement;
    expect(date.min).toBe("2026-12-03");
    expect(screen.queryByText(/source/i)).toBeNull();

    fireEvent.change(screen.getByLabelText("New trip: minutes after the last one"), { target: { value: "15" } });
    fireEvent.click(screen.getByRole("button", { name: "Add trip" }));
    expect(screen.getByLabelText("Trip 2, Charlie")).toHaveValue("07:35");
    fireEvent.change(screen.getByLabelText("Trip 2, Bravo"), { target: { value: "07:25" } });
    fireEvent.click(screen.getByRole("button", { name: "Remove trip 1" }));
    const sent = JSON.parse((container.querySelector('input[name="trips"]') as HTMLInputElement).value);
    expect(sent).toEqual([{ times: ["07:15", "07:25", "07:35"] }]);
    expect(screen.getByRole("button", { name: "Save timetable (1 trips)" })).toBeEnabled();
  });

  it("renames a stop in the editor and sends the new name with its identifier", () => {
    const { container } = render(<StopSequenceForm lines={LINES} />);
    fireEvent.change(screen.getByLabelText("Name of stop 2"), { target: { value: "Bravo Centre" } });
    const sent = JSON.parse((container.querySelector('input[name="stops"]') as HTMLInputElement).value);
    expect(sent).toEqual([{ stopId: "stop-a" }, { stopId: "stop-b", name: "Bravo Centre" }, { stopId: "stop-c" }]);
  });
});
