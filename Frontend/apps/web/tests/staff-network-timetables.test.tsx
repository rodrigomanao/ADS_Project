// Feature 003 T019: staff network and timetable maintenance (US3; RF-18, Q-05, Q-06).
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Like Next.js, the redirect error carries a NEXT_REDIRECT digest, which the actions let through.
const redirect = vi.fn((url: string) => {
  throw Object.assign(new Error(`NEXT_REDIRECT ${url}`), { digest: `NEXT_REDIRECT;replace;${url};307;` });
});
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ redirect: (url: string) => redirect(url), useRouter: () => ({ refresh }) }));

let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "metro_session" && cookieToken ? { name, value: cookieToken } : undefined),
  }),
}));

import { previewStopSequence, saveStopSequence } from "../app/staff/network/actions";
import { TimetableChanges, timetableChanges } from "../app/staff/timetables/TimetableChanges";
import { StopSequenceForm } from "../app/staff/network/StopSequenceForm";
import type { MaintainedLine } from "../app/staff/maintenance-data";
import { saveTimetable } from "../app/staff/timetables/actions";
import { TimetableForm } from "../app/staff/timetables/TimetableForm";
import { checkGrid, compareTimetables, copyTrip, gridFromTimetable, nextDay, nextTrip, retimeFollowing, shiftTrip, shiftTrips, copyTrips, tripAt, tripsFromGrid } from "../lib/staff-maintenance";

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

/** The stops of the editor's list, in order. */
function stopNames(): string[] {
  const list = screen.getByRole("list", { name: "Stops in travel order" });
  return within(list).getAllByRole("listitem").map((item) => item.querySelector(".maintenance__stop-name")?.textContent ?? "");
}

/** Chooses where the new stop goes, by the text of the option ("After Alpha", "At the start, before Alpha"…). */
function placeStop(text: string) {
  const select = screen.getByLabelText("Where to add it") as HTMLSelectElement;
  const option = within(select).getByRole("option", { name: text }) as HTMLOptionElement;
  fireEvent.change(select, { target: { value: option.value } });
}

const fetchMock = vi.fn();

beforeEach(() => {
  window.localStorage.clear();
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

  it("shifts a trip, wrapping past midnight into the next day (D-2: dayOffset, not a refusal)", () => {
    expect(shiftTrip({ times: ["23:40", "", "23:55"] }, 30)).toEqual({ times: ["00:10", "", "00:25"], startsNextDay: true });
    expect(shiftTrip({ times: ["23:40", "", "00:05"] }, 10)).toEqual({ times: ["23:50", "", "00:15"] });
    expect(shiftTrip({ times: ["00:10", "00:20", ""], startsNextDay: true }, -20)).toEqual({ times: ["23:50", "00:00", ""] });
  });

  // 2026-12-03, @hramos08: a shift also moves the trips the shifted one reaches, by the same minutes.
  it("shifts the following trips the shifted trip reaches, and stops at the first one far enough ahead", () => {
    const trips = [
      { tripId: "t-1", times: ["07:00", "07:10"] },
      { tripId: "t-2", times: ["07:10", "07:20"] },
      { tripId: "t-3", times: ["07:25", "07:35"] },
      { tripId: "t-4", times: ["08:00", "08:10"] },
    ];
    expect(shiftTrips(trips, 0, 15).map((trip) => trip.times[0])).toEqual(["07:15", "07:25", "07:40", "08:00"]);
    // Earlier: the trips before it that it reaches.
    expect(shiftTrips(trips, 2, -20).map((trip) => trip.times[0])).toEqual(["06:40", "06:50", "07:05", "08:00"]);
    // Far enough from the next trip: only that trip moves.
    expect(shiftTrips(trips, 2, 5).map((trip) => trip.times[0])).toEqual(["07:00", "07:10", "07:30", "08:00"]);
    // Compared at the first stop both trips serve.
    expect(shiftTrips([{ times: ["07:00", "07:10"] }, { times: ["", "07:12"] }], 0, 5)).toEqual([{ times: ["07:05", "07:15"] }, { times: ["", "07:17"] }]);
  });

  // 2026-12-03, @hramos08: a copy also moves the trips it reaches, by the same minutes.
  it("checks that the trips leave in order, by the time at their first stop", () => {
    const stops = [...STOPS];
    const checked = checkGrid([{ times: ["07:00", "07:10", ""] }, { times: ["", "06:55", "07:05"] }, { times: ["07:30", "", ""] }], stops);
    expect(checked.valid).toBe(false);
    expect(checked.trips[1][1].error).toBe("Leaves before trip 1 (07:00)");
    expect(checked.trips[2][0].error).toBeUndefined();
    // A short trip that starts further along, later than the trip before it, is in order.
    expect(checkGrid([{ times: ["07:00", "07:10", "07:20"] }, { times: ["", "07:05", "07:15"] }], stops).valid).toBe(true);
    // After midnight is later.
    expect(checkGrid([{ times: ["23:50", "", ""] }, { times: ["00:10", "", ""], startsNextDay: true }], stops).valid).toBe(true);
  });

  it("moves the later stops of a trip by the change of one stop, earlier or later, across midnight", () => {
    expect(retimeFollowing({ times: ["07:05", "07:10", "07:20"] }, 0, "07:00")).toEqual({ times: ["07:05", "07:15", "07:25"] });
    expect(retimeFollowing({ times: ["07:00", "07:05", "07:20"] }, 1, "07:10")).toEqual({ times: ["07:00", "07:05", "07:15"] });
    expect(retimeFollowing({ times: ["23:50", "00:05", "00:10"] }, 1, "23:55")).toEqual({ times: ["23:50", "00:05", "00:20"] });
    // Not a time: nothing else moves.
    const trip = { times: ["07:0", "07:10", "07:20"] };
    expect(retimeFollowing(trip, 0, "07:00")).toBe(trip);
  });

  it("copies a trip right after it and moves the following trips the copy reaches", () => {
    const trips = [
      { tripId: "t-1", times: ["07:00", "07:10"] },
      { tripId: "t-2", times: ["07:10", "07:20"] },
      { tripId: "t-3", times: ["07:30", "07:40"] },
    ];
    expect(copyTrips(trips, 0, 15).map((trip) => trip.times[0])).toEqual(["07:00", "07:15", "07:25", "07:30"]);
    expect(copyTrips(trips, 0, 15)[1]).toEqual({ times: ["07:15", "07:25"] });
    // Far enough from the next trip: nothing else moves.
    expect(copyTrips(trips, 0, 5).map((trip) => trip.times[0])).toEqual(["07:00", "07:05", "07:10", "07:30"]);
    // Earlier: the copy goes before the trip and moves the earlier trips it reaches.
    expect(copyTrips(trips, 1, -15).map((trip) => trip.times[0])).toEqual(["06:45", "06:55", "07:10", "07:30"]);
  });

  it("copies a trip with a shift as a new trip, without the identity of the original", () => {
    expect(copyTrip({ tripId: "t-1", times: ["07:00", "", "07:20"] }, 15)).toEqual({ times: ["07:15", "", "07:35"] });
  });

  it("checks every cell: not a time, earlier than the stop before, and next-day cells after midnight", () => {
    const checked = checkGrid([{ times: ["07:00", "7h", "07:20"] }, { times: ["07:30", "07:10", ""] }, { times: ["23:50", "", "00:10"] }], STOPS);
    expect(checked.valid).toBe(false);
    expect(checked.trips[0][1]).toEqual({ error: "Not a time (HH:MM)" });
    expect(checked.trips[1][1]).toEqual({ error: "Earlier than Alpha (07:30)" });
    expect(checked.trips[2][0]).toEqual({ dayOffset: 0 });
    expect(checked.trips[2][2]).toEqual({ dayOffset: 1 });
    expect(checkGrid([{ times: ["7:05", "07:10", ""] }], STOPS)).toMatchObject({ valid: true, trips: [[{ dayOffset: 0 }, { dayOffset: 0 }, {}]] });
  });

  it("compares the edited trips with the version in effect for the preview", () => {
    const before = [
      { tripId: "t-1", times: ["07:00", "07:10", "07:20"] },
      { tripId: "t-2", times: ["08:00", "08:10", "08:20"] },
    ];
    const after = [
      { tripId: "t-1", times: ["07:00", "07:12", "07:20"] },
      { times: ["09:00", "09:10", "09:20"] },
    ];
    expect(compareTimetables(before, after, STOPS)).toEqual({
      added: ["Starts 09:00 at Alpha"],
      removed: ["Starts 08:00 at Alpha"],
      changed: ["Starts 07:00 at Alpha: Bravo 07:10 → 07:12"],
    });
  });

  it("gives the next trip from the last two, or from the given minutes when there is one trip", () => {
    const trips = [{ times: ["07:00", "07:10"] }, { times: ["07:30", "07:40"] }];
    expect(nextTrip(trips, 15, 2)).toEqual({ times: ["08:00", "08:10"] });
    // The gap is measured at the first stop both trips serve.
    expect(nextTrip([{ times: ["", "07:10"] }, { times: ["07:20", "07:30"] }], 15, 2)).toEqual({ times: ["07:40", "07:50"] });
    expect(nextTrip([{ times: ["07:00", "07:10"] }], 15, 2)).toEqual({ times: ["07:15", "07:25"] });
    expect(nextTrip([{ times: ["23:20", "23:30"] }, { times: ["23:50", "00:00"] }], 15, 2)).toEqual({ times: ["00:20", "00:30"], startsNextDay: true });
    expect(nextTrip([], 15, 3)).toEqual({ times: ["", "", ""] });
    // Two trips at the same time give no gap: the given minutes are used.
    expect(nextTrip([{ times: ["07:00", "07:10"] }, { times: ["07:00", "07:10"] }], 15, 2)).toEqual({ times: ["07:15", "07:25"] });
  });

  it("places a trip at a departure time with the running times of the last whole-line trip before it", () => {
    const trips = [{ tripId: "t-1", times: ["07:00", "07:10"] }, { tripId: "t-2", times: ["07:30", "07:42"] }];
    expect(tripAt(trips, "07:15", 2)).toEqual({ index: 1, trip: { times: ["07:15", "07:25"] } });
    expect(tripAt(trips, "08:00", 2)).toEqual({ index: 2, trip: { times: ["08:00", "08:12"] } });
    // Before the first trip: the first trip's running times.
    expect(tripAt(trips, "06:00", 2)).toEqual({ index: 0, trip: { times: ["06:00", "06:10"] } });
    // A short trip keeps its pattern: the time is where it starts.
    expect(tripAt([{ times: ["", "07:10"] }], "09:00", 2)).toEqual({ index: 1, trip: { times: ["", "09:00"] } });
    // After the last trip of the evening, a small hour is the next day.
    const evening = [{ times: ["06:00", "06:10"] }, { times: ["23:50", "00:00"] }];
    expect(tripAt(evening, "00:30", 2)).toEqual({ index: 2, trip: { times: ["00:30", "00:40"], startsNextDay: true } });
    expect(tripAt(evening, "05:00", 2)).toEqual({ index: 0, trip: { times: ["05:00", "05:10"] } });
    expect(tripAt(trips, "7h", 2)).toBeNull();
    expect(tripAt([], "07:00", 2)).toEqual({ index: 0, trip: { times: ["07:00", ""] } });
    // The trip just before is short: the new trip copies the last trip before it that runs the whole line, so it
    // has times at every stop (a trial stop at the end included).
    const mixed = [{ times: ["07:00", "07:10", "07:15"] }, { times: ["07:30", "07:40", ""] }];
    expect(tripAt(mixed, "08:00", 3)).toEqual({ index: 2, trip: { times: ["08:00", "08:10", "08:15"] } });
    // Before every whole-line trip: the first of them.
    const lateFull = [{ times: ["07:00", "07:10", ""] }, { times: ["09:00", "09:12", "09:20"] }];
    expect(tripAt(lateFull, "08:00", 3)).toEqual({ index: 1, trip: { times: ["08:00", "08:12", "08:20"] } });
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

    expect(state).toEqual({ kind: "saved", lineId: "line-1", directionId: "outbound", stops: STOPS, changedDirections: [] });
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
    const names = () => stopNames();
    expect(names()).toEqual(["Alpha", "Bravo", "Charlie"]);

    // Redesigned form (2026-12-04): line and direction are radio rows.
    fireEvent.click(screen.getByRole("radio", { name: "Charlie → Alpha" }));
    expect(names()).toEqual(["Charlie", "Bravo", "Alpha"]);
    expect(screen.queryByText(/not saved yet/)).toBeNull();
    expect(screen.getByRole("button", { name: "Review changes" })).toBeDisabled();
  });

  it("adds a new stop at a position and removes stops, and sends them in order", () => {
    const { container } = render(<StopSequenceForm lines={LINES} />);
    const sent = () => JSON.parse((container.querySelector('input[name="stops"]') as HTMLInputElement).value);

    fireEvent.change(screen.getByLabelText("Name of the new stop"), { target: { value: "Delta" } });
    placeStop("After Alpha");
    fireEvent.change(screen.getByLabelText("Minutes from the stop before"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Minutes to the stop after"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to the list" }));
    expect(sent()).toEqual([{ stopId: "stop-a" }, { name: "Delta", minutesFromPrevious: 2, minutesToNext: 3 }, { stopId: "stop-b" }, { stopId: "stop-c" }]);
    expect(screen.getByText(/not saved yet/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Review changes" })).toBeEnabled();

    // Delta is now the first stop: only its minutes to the stop after still apply.
    fireEvent.click(screen.getByRole("button", { name: "Remove Alpha" }));
    expect(sent()).toEqual([{ name: "Delta", minutesToNext: 3 }, { stopId: "stop-b" }, { stopId: "stop-c" }]);

    // Redesigned card (2026-12-04): an existing stop is picked after choosing "Existing stop".
    fireEvent.click(screen.getByRole("button", { name: "Existing stop" }));
    fireEvent.change(screen.getByLabelText("Stop"), { target: { value: "stop-a" } });
    fireEvent.change(screen.getByLabelText("Minutes from the stop before"), { target: { value: "6" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to the list" }));
    expect(sent()).toEqual([{ name: "Delta", minutesToNext: 3 }, { stopId: "stop-b" }, { stopId: "stop-c" }, { stopId: "stop-a", minutesFromPrevious: 6 }]);
  });

  // 2026-12-04, @rodrigomanao: the place can be picked with + on the route, which shows the stop being added there.
  it("picks the place from the route and shows the stop being added there until it is added", () => {
    const { container } = render(<StopSequenceForm lines={LINES} />);
    fireEvent.click(screen.getByRole("button", { name: "Add a stop after Bravo" }));
    expect((screen.getByLabelText("Where to add it") as HTMLSelectElement).selectedOptions[0].textContent).toBe("After Bravo");
    fireEvent.change(screen.getByLabelText("Name of the new stop"), { target: { value: "Delta" } });
    const ghost = container.querySelector(".maint-route__ghost");
    expect(ghost).toHaveTextContent("Delta");
    expect(ghost?.previousElementSibling).toHaveTextContent("Bravo");
    expect(stopNames()).toEqual(["Alpha", "Bravo", "Charlie"]);

    fireEvent.click(screen.getByRole("button", { name: "Minutes from the stop before: one more" }));
    fireEvent.click(screen.getByRole("button", { name: "Minutes to the stop after: one more" }));
    fireEvent.click(screen.getByRole("button", { name: "Add to the list" }));
    expect(stopNames()).toEqual(["Alpha", "Bravo", "Delta", "Charlie"]);
    expect(container.querySelector(".maint-route__ghost")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add a stop before Alpha" }));
    expect((screen.getByLabelText("Where to add it") as HTMLSelectElement).value).toBe("__start__");
  });

  // 2026-12-04, @rodrigomanao: a disabled "Add to the list" looked like loading; it now says what is missing.
  it("says what is still needed before a stop can be added", () => {
    render(<StopSequenceForm lines={LINES} />);
    const button = screen.getByRole("button", { name: "Add to the list" });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription("Type the name of the new stop.");
    fireEvent.change(screen.getByLabelText("Name of the new stop"), { target: { value: "Delta" } });
    expect(button).toHaveAccessibleDescription("Give the minutes from Charlie.");
    fireEvent.change(screen.getByLabelText("Minutes from the stop before"), { target: { value: "2" } });
    expect(button).toBeEnabled();
    expect(screen.queryByText(/Give the minutes/)).toBeNull();
  });

  it("links the two maintenance pages, marking the current one", () => {
    render(<StopSequenceForm lines={LINES} />);
    const nav = screen.getByRole("navigation", { name: "Maintenance" });
    expect(within(nav).getByRole("link", { name: "Network" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Timetables" })).toHaveAttribute("href", "/staff/timetables");
  });

  function answerTimetable(trips: { tripId: string; stops: { stopId: string; name: string; scheduledTime: string; dayOffset: number }[] }[]) {
    fetchMock.mockImplementation(async (url: string) =>
      url.includes("/timetables")
        ? json(200, { lineId: "line-1", directionId: "outbound", serviceDayType: "WEEKDAY", trips })
        : json(200, { lineId: "line-1", directionId: "outbound", stops: STOPS }),
    );
  }
  const ONE_TRIP = [{ tripId: "t-1", stops: [{ stopId: "stop-a", name: "Alpha", scheduledTime: "07:00", dayOffset: 0 }, { stopId: "stop-c", name: "Charlie", scheduledTime: "07:20", dayOffset: 0 }] }];

  it("shows the timetable with one column per trip and one row per stop, from tomorrow by default (D-2)", async () => {
    const trips = [{ tripId: "t-1", stops: [{ stopId: "stop-a", name: "Alpha", scheduledTime: "07:00", dayOffset: 0 }, { stopId: "stop-c", name: "Charlie", scheduledTime: "07:20", dayOffset: 0 }] }];
    fetchMock.mockImplementation(async (url: string) =>
      url.includes("/timetables")
        ? json(200, { lineId: "line-1", directionId: "outbound", serviceDayType: "WEEKDAY", trips })
        : json(200, { lineId: "line-1", directionId: "outbound", stops: STOPS }),
    );
    render(<TimetableForm lines={LINES} firstAllowedDate="2026-12-04" />);

    expect(await screen.findByLabelText("Trip 1, Alpha")).toHaveValue("07:00");
    expect(screen.getByLabelText("Trip 1, Bravo")).toHaveValue("");
    const grid = screen.getByRole("table", { name: "Timetable grid" });
    expect(within(grid).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(expect.arrayContaining([expect.stringContaining("Trip 1")]));
    expect(within(grid).getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual(["Alpha", "Bravo", "Charlie"]);
    // Redesigned form (2026-12-04): the day comes from the site's calendar, which disables days before tomorrow.
    const date = document.querySelector<HTMLInputElement>('input[name="effectiveFrom"]');
    expect(date?.value).toBe("2026-12-04");
    fireEvent.click(screen.getByRole("button", { name: /^Applies from/ }));
    expect(screen.getByRole("button", { name: "Friday, 4 December 2026" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Thursday, 3 December 2026" })).toBeDisabled();
    expect(screen.queryByText(/source/i)).toBeNull();
  });

  // 2026-12-03, @hramos08: a new trip comes with times that follow the other trips.
  it("adds a trip with times: the last trip again, as far after it as the last two trips are apart", async () => {
    answerTimetable([
      ...ONE_TRIP,
      { tripId: "t-2", stops: [{ stopId: "stop-a", name: "Alpha", scheduledTime: "07:30", dayOffset: 0 }, { stopId: "stop-c", name: "Charlie", scheduledTime: "07:52", dayOffset: 0 }] },
    ]);
    render(<TimetableForm lines={LINES} firstAllowedDate="2026-12-04" />);
    await screen.findByLabelText("Trip 2, Alpha");

    // The departure is suggested from the last two trips; adding it puts the trip in its place.
    expect(screen.getByLabelText("New trip leaves at")).toHaveValue("08:00");
    fireEvent.click(screen.getByRole("button", { name: "Add trip" }));
    expect(screen.getByLabelText("Trip 3, Alpha")).toHaveValue("08:00");
    expect(screen.getByLabelText("Trip 3, Bravo")).toHaveValue("");
    expect(screen.getByLabelText("Trip 3, Charlie")).toHaveValue("08:22");
  });

  // 2026-12-03, @hramos08: "where I want": staff choose when the new trip leaves.
  it("adds a trip at the time staff choose, in time order, with the running times of the trip before it", async () => {
    answerTimetable([
      ...ONE_TRIP,
      { tripId: "t-2", stops: [{ stopId: "stop-a", name: "Alpha", scheduledTime: "07:30", dayOffset: 0 }, { stopId: "stop-c", name: "Charlie", scheduledTime: "07:52", dayOffset: 0 }] },
    ]);
    render(<TimetableForm lines={LINES} firstAllowedDate="2026-12-04" />);
    await screen.findByLabelText("Trip 2, Alpha");

    fireEvent.change(screen.getByLabelText("New trip leaves at"), { target: { value: "07:15" } });
    fireEvent.click(screen.getByRole("button", { name: "Add trip" }));
    expect(screen.getByLabelText("Trip 2, Alpha")).toHaveValue("07:15");
    expect(screen.getByLabelText("Trip 2, Charlie")).toHaveValue("07:35");
    expect(screen.getByLabelText("Trip 3, Alpha")).toHaveValue("07:30");

    fireEvent.change(screen.getByLabelText("New trip leaves at"), { target: { value: "7h" } });
    expect(screen.getByRole("button", { name: "Add trip" })).toBeDisabled();
  });

  it("still adds an empty trip to fill by hand, and says what the minutes are for", async () => {
    answerTimetable(ONE_TRIP);
    render(<TimetableForm lines={LINES} firstAllowedDate="2026-12-04" />);
    await screen.findByLabelText("Trip 1, Alpha");
    fireEvent.click(screen.getByRole("button", { name: "Add empty trip" }));
    expect(screen.getByLabelText("Trip 2, Alpha")).toHaveValue("");
    expect(screen.getByLabelText("Trip 2, Charlie")).toHaveValue("");
    expect(screen.getByLabelText("Minutes for the copy")).toBeInTheDocument();
  });

  // 2026-12-03, @hramos08: changing one stop's time moves the later stops of the trip; trips go in departure order.
  it("moves the later stops of a trip when staff change the time of a stop", async () => {
    answerTimetable(ONE_TRIP);
    render(<TimetableForm lines={LINES} firstAllowedDate="2026-12-04" />);
    const alpha = await screen.findByLabelText("Trip 1, Alpha");
    fireEvent.focus(alpha);
    fireEvent.change(alpha, { target: { value: "07:" } });
    fireEvent.change(alpha, { target: { value: "07:05" } });
    fireEvent.blur(alpha);
    expect(screen.getByLabelText("Trip 1, Alpha")).toHaveValue("07:05");
    expect(screen.getByLabelText("Trip 1, Charlie")).toHaveValue("07:25");
  });

  it("does not let a trip leave before the trip on its left", async () => {
    answerTimetable(ONE_TRIP);
    render(<TimetableForm lines={LINES} firstAllowedDate="2026-12-04" />);
    await screen.findByLabelText("Trip 1, Alpha");
    fireEvent.click(screen.getByRole("button", { name: "Add empty trip" }));
    fireEvent.change(screen.getByLabelText("Trip 2, Alpha"), { target: { value: "06:50" } });
    expect(screen.getByLabelText("Trip 2, Alpha")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Leaves before trip 1 (07:00)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Preview changes" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Trip 2, Alpha"), { target: { value: "07:00" } });
    expect(screen.getByLabelText("Trip 2, Alpha")).not.toHaveAttribute("aria-invalid", "true");
  });

  // 2026-12-04, @rodrigomanao: a trip is moved by dragging its header (or with the arrow keys), not with a button.
  it("copies a trip with a shift, moves a whole trip and deletes a trip", async () => {
    answerTimetable(ONE_TRIP);
    const { container } = render(<TimetableForm lines={LINES} firstAllowedDate="2026-12-04" />);
    await screen.findByLabelText("Trip 1, Alpha");

    fireEvent.change(screen.getByLabelText("Minutes for the copy"), { target: { value: "15" } });
    fireEvent.click(screen.getByRole("button", { name: "Copy trip 1 with the shift" }));
    expect(screen.getByLabelText("Trip 2, Alpha")).toHaveValue("07:15");
    expect(screen.getByLabelText("Trip 2, Charlie")).toHaveValue("07:35");

    expect(screen.queryByRole("button", { name: /^Shift trip/ })).toBeNull();
    fireEvent.keyDown(screen.getByRole("button", { name: "Move trip 2" }), { key: "ArrowLeft", shiftKey: true });
    expect(screen.getByLabelText("Trip 2, Alpha")).toHaveValue("07:10");
    fireEvent.keyDown(screen.getByRole("button", { name: "Move trip 2" }), { key: "ArrowRight" });
    expect(screen.getByLabelText("Trip 2, Alpha")).toHaveValue("07:11");
    fireEvent.keyDown(screen.getByRole("button", { name: "Move trip 2" }), { key: "ArrowLeft" });

    fireEvent.click(screen.getByRole("button", { name: "Remove trip 1" }));
    const sent = JSON.parse((container.querySelector('input[name="trips"]') as HTMLInputElement).value);
    expect(sent).toEqual([{ times: ["07:10", "", "07:30"] }]);
  });

  it("moves a trip by dragging its header sideways, a minute for every six pixels", async () => {
    answerTimetable(ONE_TRIP);
    render(<TimetableForm lines={LINES} firstAllowedDate="2026-12-04" />);
    await screen.findByLabelText("Trip 1, Alpha");

    const handle = screen.getByRole("button", { name: "Move trip 1" });
    fireEvent.pointerDown(handle, { button: 0, clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 160, pointerId: 1 });
    fireEvent.pointerUp(handle, { clientX: 160, pointerId: 1 });
    expect(screen.getByLabelText("Trip 1, Alpha")).toHaveValue("07:10");
    expect(screen.getByLabelText("Trip 1, Charlie")).toHaveValue("07:30");
  });

  it("says how far a moved trip moved, and lists every change only on request", () => {
    const before = Array.from({ length: 10 }, (_, index) => ({ tripId: `t-${index}`, times: [`0${index}:00`, "", `0${index}:20`] }));
    const after = before.map((trip) => shiftTrip(trip, 30));
    const changes = timetableChanges(before, after, STOPS);
    expect(changes[0]).toMatchObject({ kind: "changed", number: 1, from: "00:00", to: "00:30", moved: 30 });
    render(<TimetableChanges changes={[...changes, ...timetableChanges(before, before.slice(1), STOPS)]} />);
    expect(screen.getAllByRole("listitem").filter((item) => item.closest('[aria-label="Changed trips"]'))).toHaveLength(8);
    fireEvent.click(screen.getByRole("button", { name: /^Show all \d+ changes$/ }));
    expect(screen.getByText("Removed (1)")).toBeInTheDocument();
    expect(screen.getByText("left 00:00")).toBeInTheDocument();
  });

  // 2026-12-04, @rodrigomanao: a save shows a saved card, as a purchase does, and the grid then shows the saved version.
  it("after saving, shows the saved card and keeps the saved version as the grid", async () => {
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === "PUT") return json(201, { timetableVersionId: "v-2", lineId: "line-1", directionId: "outbound", serviceDayType: "WEEKDAY", effectiveFrom: "2026-12-04" });
      return url.includes("/timetables")
        ? json(200, { lineId: "line-1", directionId: "outbound", serviceDayType: "WEEKDAY", trips: ONE_TRIP })
        : json(200, { lineId: "line-1", directionId: "outbound", stops: STOPS });
    });
    render(<TimetableForm lines={LINES} firstAllowedDate="2026-12-04" />);
    await screen.findByLabelText("Trip 1, Alpha");

    fireEvent.click(screen.getByRole("button", { name: "Add empty trip" }));
    fireEvent.change(screen.getByLabelText("Trip 2, Alpha"), { target: { value: "08:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Preview changes" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm and save" }));

    const saved = await screen.findByRole("region", { name: "Saved" });
    expect(within(saved).getByRole("status")).toHaveTextContent("Timetable saved2 trips, from Fri, 4 Dec 2026.");
    expect(screen.queryByRole("region", { name: "Changes before saving" })).toBeNull();
    expect(screen.getByLabelText("Trip 2, Alpha")).toHaveValue("08:00");
    expect(screen.getByText("Saved · from Fri, 4 Dec 2026")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Discard changes" })).toBeNull();

    fireEvent.click(within(saved).getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByRole("region", { name: "Saved" })).toBeNull();
  });

  // TIMETABLE_VERSION_EXISTS (contract, 409): the page says why and offers the next day (2026-12-04, @rodrigomanao).
  it("when a version already starts on the chosen day, offers the next day", async () => {
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === "PUT") return json(409, { code: "TIMETABLE_VERSION_EXISTS", message: "A timetable version already starts on this date." });
      return url.includes("/timetables")
        ? json(200, { lineId: "line-1", directionId: "outbound", serviceDayType: "WEEKDAY", trips: ONE_TRIP })
        : json(200, { lineId: "line-1", directionId: "outbound", stops: STOPS });
    });
    const { container } = render(<TimetableForm lines={LINES} firstAllowedDate="2026-12-04" />);
    await screen.findByLabelText("Trip 1, Alpha");
    fireEvent.click(screen.getByRole("button", { name: "Add empty trip" }));
    fireEvent.change(screen.getByLabelText("Trip 2, Alpha"), { target: { value: "08:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Preview changes" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm and save" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("A version of this timetable already starts on Fri, 4 Dec 2026.");
    fireEvent.click(within(alert).getByRole("button", { name: "Apply from Sat, 5 Dec 2026" }));
    expect(container.querySelector<HTMLInputElement>('input[name="effectiveFrom"]')?.value).toBe("2026-12-05");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: "Confirm and save" })).toBeEnabled();
  });

  // 2026-12-04, @rodrigomanao: changes can be forgotten before saving.
  it("discards the changes and goes back to the timetable in effect", async () => {
    answerTimetable(ONE_TRIP);
    render(<TimetableForm lines={LINES} firstAllowedDate="2026-12-04" />);
    await screen.findByLabelText("Trip 1, Alpha");
    expect(screen.queryByRole("button", { name: "Discard changes" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Add empty trip" }));
    fireEvent.click(screen.getByRole("button", { name: "Preview changes" }));
    fireEvent.click(within(screen.getByRole("region", { name: "Changes before saving" })).getByRole("button", { name: "Discard changes" }));
    expect(screen.queryByRole("region", { name: "Changes before saving" })).toBeNull();
    expect(screen.queryByLabelText("Trip 2, Alpha")).toBeNull();
    expect(screen.getByLabelText("Trip 1, Alpha")).toHaveValue("07:00");
  });

  it("discards the stop changes that are not saved", () => {
    render(<StopSequenceForm lines={LINES} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove Alpha" }));
    expect(stopNames()).toEqual(["Bravo", "Charlie"]);
    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(stopNames()).toEqual(["Alpha", "Bravo", "Charlie"]);
    expect(screen.getByRole("button", { name: "Review changes" })).toBeDisabled();
  });

  it("shows each error in its cell and blocks the preview until it is fixed; a trip past midnight is the next day", async () => {
    answerTimetable(ONE_TRIP);
    render(<TimetableForm lines={LINES} firstAllowedDate="2026-12-04" />);
    await screen.findByLabelText("Trip 1, Alpha");

    fireEvent.change(screen.getByLabelText("Trip 1, Bravo"), { target: { value: "7h" } });
    expect(screen.getByLabelText("Trip 1, Bravo")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Trip 1, Bravo")).toHaveAccessibleDescription("Not a time (HH:MM)");
    expect(screen.getByRole("button", { name: "Preview changes" })).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Trip 1, Bravo"), { target: { value: "06:50" } });
    expect(screen.getByLabelText("Trip 1, Bravo")).toHaveAccessibleDescription("Earlier than Alpha (07:00)");

    fireEvent.change(screen.getByLabelText("Trip 1, Alpha"), { target: { value: "23:50" } });
    fireEvent.change(screen.getByLabelText("Trip 1, Bravo"), { target: { value: "23:58" } });
    fireEvent.change(screen.getByLabelText("Trip 1, Charlie"), { target: { value: "00:10" } });
    expect(screen.getByLabelText("Trip 1, Charlie")).not.toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Trip 1, Charlie")).toHaveAccessibleDescription("Next day");
    expect(screen.getByRole("button", { name: "Preview changes" })).toBeEnabled();
  });

  it("shows a before/after preview and only then offers to save", async () => {
    answerTimetable(ONE_TRIP);
    render(<TimetableForm lines={LINES} firstAllowedDate="2026-12-04" />);
    await screen.findByLabelText("Trip 1, Alpha");
    expect(screen.queryByRole("button", { name: "Confirm and save" })).toBeNull();

    fireEvent.change(screen.getByLabelText("Trip 1, Bravo"), { target: { value: "07:10" } });
    fireEvent.click(screen.getByRole("button", { name: "Copy trip 1 with the shift" }));
    fireEvent.click(screen.getByRole("button", { name: "Preview changes" }));

    // 2026-12-04, @rodrigomanao: one short row per trip; the stop by stop times only behind "Details".
    const preview = screen.getByRole("region", { name: "Changes before saving" });
    expect(within(preview).getByText("Added (1)")).toBeInTheDocument();
    expect(within(preview).getByText("Changed (1)")).toBeInTheDocument();
    const rows = within(within(preview).getByRole("list", { name: "Changed trips" })).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("ChangedTrip 1leaves 07:001 stop");
    expect(rows[1]).toHaveTextContent("AddedTrip 2leaves 07:30");
    expect(within(preview).queryByRole("table")).toBeNull();
    fireEvent.click(within(rows[0]).getByRole("button", { name: "Details of trip 1" }));
    const details = within(preview).getByRole("table", { name: "Trip 1, stop by stop" });
    expect(within(details).getByRole("row", { name: "Bravo — 07:10" })).toBeInTheDocument();
    expect(within(preview).getByText(/applies from Fri, 4 Dec 2026/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirm and save" })).toHaveAttribute("type", "submit");

    fireEvent.click(screen.getByRole("button", { name: "Back to editing" }));
    expect(screen.queryByRole("region", { name: "Changes before saving" })).toBeNull();
  });

  // 2026-12-03, @hramos08: stops can only be added and removed, not moved or renamed.
  it("does not let staff move or rename a stop in the list", () => {
    render(<StopSequenceForm lines={LINES} />);
    const list = screen.getByRole("list", { name: "Stops in travel order" });
    expect(within(list).queryAllByRole("textbox")).toHaveLength(0);
    expect(within(list).queryByRole("button", { name: /^Move / })).toBeNull();
    expect(within(list).getAllByRole("button", { name: /^Remove / })).toHaveLength(3);
    expect(stopNames()).toEqual(["Alpha", "Bravo", "Charlie"]);
  });
});

const TWO_LINES: MaintainedLine[] = [
  ...LINES,
  {
    lineId: "line-2",
    designation: "Line 2",
    directions: [{ directionId: "return", label: "Charlie → Delta", stops: [STOPS[2], STOPS[1], { stopId: "stop-d", name: "Delta" }] }],
  },
];

const PREVIEW = {
  changes: [
    { lineId: "line-1", directionId: "outbound", propagated: false, before: STOPS, after: [STOPS[0], STOPS[2], STOPS[1]] },
    {
      lineId: "line-2",
      directionId: "return",
      propagated: true,
      before: [STOPS[2], STOPS[1], { stopId: "stop-d", name: "Delta" }],
      after: [STOPS[1], STOPS[2], { stopId: "stop-d", name: "Delta" }],
    },
  ],
  tripsNeedingTimes: [
    {
      lineId: "line-1",
      directionId: "outbound",
      timetableVersionId: "v-1",
      serviceDayType: "WEEKDAY",
      effectiveFrom: "2026-11-28",
      tripId: "t-1",
      stops: [
        { stopId: "stop-a", name: "Alpha", scheduledTime: "07:00", dayOffset: 0 },
        { stopId: "stop-c", name: "Charlie", scheduledTime: "07:20", dayOffset: 0 },
        { stopId: "stop-b", name: "Bravo", scheduledTime: "07:10", dayOffset: 0 },
      ],
    },
  ],
};

describe("stop-sequence preview (D-5)", () => {
  it("asks core what the change would do, as staff, without saving", async () => {
    fetchMock.mockResolvedValue(json(200, PREVIEW));
    const answer = await previewStopSequence("line-1", "outbound", [{ stopId: "stop-a" }, { stopId: "stop-c" }, { stopId: "stop-b" }], []);
    expect(answer).toEqual({ kind: "preview", ...PREVIEW });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v2\/staff\/lines\/line-1\/directions\/outbound\/stops\/preview$/);
    expect(init.method).toBe("POST");
  });

  it("saves the typed times with the sequence and reports the other directions that changed", async () => {
    fetchMock.mockResolvedValue(
      json(200, { lineId: "line-1", directionId: "outbound", stops: STOPS, changedDirections: [{ lineId: "line-2", directionId: "return" }] }),
    );
    const typed = [{ tripId: "t-1", stopId: "stop-b", scheduledTime: "07:25", dayOffset: 0 }];
    const state = await saveStopSequence(
      { kind: "idle" },
      form({ lineId: "line-1", directionId: "outbound", stops: JSON.stringify([{ stopId: "stop-a" }]), stopTimes: JSON.stringify(typed) }),
    );
    expect(state).toEqual({
      kind: "saved",
      lineId: "line-1",
      directionId: "outbound",
      stops: STOPS,
      changedDirections: [{ lineId: "line-2", directionId: "return" }],
    });
    expect(JSON.parse(String((fetchMock.mock.calls[0] as [string, RequestInit])[1].body))).toEqual({ stops: [{ stopId: "stop-a" }], stopTimes: typed });
  });

  it("lists the directions that will change, asks for confirmation and takes new times for the listed trips", async () => {
    fetchMock.mockResolvedValue(json(200, PREVIEW));
    const { container } = render(<StopSequenceForm lines={TWO_LINES} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove Bravo" }));
    expect(screen.queryByRole("button", { name: "Confirm and save" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Review changes" }));
    const review = await screen.findByRole("region", { name: "Changes before saving" });
    expect(within(review).getByText("Line 1 · Alpha → Charlie")).toBeInTheDocument();
    expect(within(review).getByText("Line 2 · Charlie → Delta")).toBeInTheDocument();
    expect(within(review).getByText(/also changes/i)).toBeInTheDocument();
    expect(within(review).getByText(/1 trip needs new times/i)).toBeInTheDocument();

    // Charlie now comes before Bravo but is still 07:20: its cell is flagged until a later time is typed for Bravo.
    const bravo = within(review).getByLabelText("Trip leaving 07:00, Bravo");
    expect(bravo).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Confirm and save" })).toBeDisabled();
    fireEvent.change(bravo, { target: { value: "07:25" } });
    expect(bravo).not.toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Confirm and save" })).toBeEnabled();
    expect(JSON.parse((container.querySelector('input[name="stopTimes"]') as HTMLInputElement).value)).toEqual([
      { tripId: "t-1", stopId: "stop-b", scheduledTime: "07:25", dayOffset: 0 },
    ]);
  });

  it("shows core's refusal of the preview", async () => {
    fetchMock.mockResolvedValue(json(400, { code: "INVALID_STOP_SEQUENCE", message: "The stop sequence names a stop that does not exist." }));
    render(<StopSequenceForm lines={LINES} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove Bravo" }));
    fireEvent.click(screen.getByRole("button", { name: "Review changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The stop sequence names a stop that does not exist.");
  });
});

// Stops added with minutes and other directions (2026-12-03, @hramos08): saved in core, which writes the times.
describe("stop editor: an added stop's minutes and other directions", () => {
  const add = (name: string, position: string) => {
    fireEvent.change(screen.getByLabelText("Name of the new stop"), { target: { value: name } });
    placeStop(position);
  };
  const minutes = (fromPrevious: string, toNext: string) => {
    fireEvent.change(screen.getByLabelText("Minutes from the stop before"), { target: { value: fromPrevious } });
    fireEvent.change(screen.getByLabelText("Minutes to the stop after"), { target: { value: toNext } });
  };

  // 2026-12-03, @hramos08: staff choose the stop the new one goes after, instead of typing a position number.
  it("offers the start and every stop of the list to put the new stop after, at the end by default", () => {
    render(<StopSequenceForm lines={LINES} />);
    const select = screen.getByLabelText("Where to add it") as HTMLSelectElement;
    expect(within(select).getAllByRole("option").map((option) => option.textContent)).toEqual([
      "At the start, before Alpha",
      "After Alpha",
      "After Bravo",
      "After Charlie (at the end)",
    ]);
    expect(select.selectedOptions[0].textContent).toBe("After Charlie (at the end)");

    add("Echo", "After Bravo");
    minutes("3", "4");
    fireEvent.click(screen.getByRole("button", { name: "Add to the list" }));
    expect(stopNames()).toEqual(["Alpha", "Bravo", "Echo", "Charlie"]);
    expect((screen.getByLabelText("Where to add it") as HTMLSelectElement).selectedOptions[0].textContent).toBe("After Charlie (at the end)");
    expect(within(screen.getByLabelText("Where to add it")).getByRole("option", { name: "After Echo" })).toBeInTheDocument();
  });

  it("asks the minutes from the stop before and to the stop after, only those that exist at the position", () => {
    render(<StopSequenceForm lines={LINES} />);
    add("Echo", "After Alpha");
    expect(screen.getByRole("button", { name: "Add to the list" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Minutes from the stop before"), { target: { value: "3" } });
    expect(screen.getByRole("button", { name: "Add to the list" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Minutes to the stop after"), { target: { value: "4" } });
    expect(screen.getByRole("button", { name: "Add to the list" })).toBeEnabled();

    add("Echo", "At the start, before Alpha");
    expect(screen.queryByLabelText("Minutes from the stop before")).toBeNull();
    expect(screen.getByLabelText("Minutes to the stop after")).toBeInTheDocument();

    add("Echo", "After Charlie (at the end)");
    expect(screen.getByLabelText("Minutes from the stop before")).toBeInTheDocument();
    expect(screen.queryByLabelText("Minutes to the stop after")).toBeNull();
  });

  it("sends the minutes and the other directions chosen to core, in the review and in the save", async () => {
    fetchMock.mockResolvedValue(
      json(200, {
        changes: [
          { lineId: "line-1", directionId: "outbound", propagated: false, before: STOPS, after: [STOPS[0], { stopId: null, name: "Echo" }, STOPS[1], STOPS[2]] },
          { lineId: "line-1", directionId: "return", propagated: true, before: [...STOPS].reverse(), after: [STOPS[2], STOPS[1], { stopId: null, name: "Echo" }, STOPS[0]] },
        ],
        tripsNeedingTimes: [],
      }),
    );
    const { container } = render(<StopSequenceForm lines={LINES} />);
    add("Echo", "After Alpha");
    const other = screen.getByRole("checkbox", { name: "This line, the other direction (Charlie → Alpha)" });
    expect(other).not.toBeChecked();
    fireEvent.click(other);
    minutes("3", "4");
    fireEvent.click(screen.getByRole("button", { name: "Add to the list" }));
    expect(screen.getByText("Also on Line 1 · Charlie → Alpha")).toBeInTheDocument();

    const echo = { name: "Echo", minutesFromPrevious: 3, minutesToNext: 4, alsoIn: [{ lineId: "line-1", directionId: "return" }] };
    fireEvent.click(screen.getByRole("button", { name: "Review changes" }));
    const review = await screen.findByRole("region", { name: "Changes before saving" });
    expect(JSON.parse(String((fetchMock.mock.calls[0] as [string, RequestInit])[1].body)).stops).toEqual([{ stopId: "stop-a" }, echo, { stopId: "stop-b" }, { stopId: "stop-c" }]);
    expect(within(review).getByText("Line 1 · Charlie → Alpha")).toBeInTheDocument();
    expect(within(review).getByRole("button", { name: "Confirm and save" })).toBeEnabled();
    expect(JSON.parse((container.querySelector('input[name="stops"]') as HTMLInputElement).value)[1]).toEqual(echo);
  });

  it("offers no other direction at the start or the end of the list", () => {
    render(<StopSequenceForm lines={LINES} />);
    add("Echo", "At the start, before Alpha");
    expect(screen.queryByRole("checkbox")).toBeNull();
    add("Echo", "After Charlie (at the end)");
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("does not save two new stops next to each other", async () => {
    fetchMock.mockResolvedValue(json(200, { changes: [], tripsNeedingTimes: [] }));
    render(<StopSequenceForm lines={LINES} />);
    add("Echo", "After Alpha");
    minutes("3", "4");
    fireEvent.click(screen.getByRole("button", { name: "Add to the list" }));
    add("Foxtrot", "After Echo");
    fireEvent.change(screen.getByLabelText("Minutes from the stop before"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Minutes to the stop after"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to the list" }));
    fireEvent.click(screen.getByRole("button", { name: "Review changes" }));
    const review = await screen.findByRole("region", { name: "Changes before saving" });
    expect(within(review).getByRole("alert")).toHaveTextContent("Two new stops are next to each other");
    expect(within(review).getByRole("button", { name: "Confirm and save" })).toBeDisabled();
  });
});
