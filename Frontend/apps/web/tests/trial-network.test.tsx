// Trial changes to the network kept in the browser (2026-12-03, @hramos08): nothing is saved in core, but the
// staff editor keeps them when staff come back, and the home map on that browser shows them.
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NetworkMapSection from "../app/NetworkMapSection";
import { JourneyPlanner } from "../app/timetables/JourneyPlanner";
import { clearTrialNetwork, readTrialNetwork, withTrialNetwork, writeTrialNetwork } from "../lib/trial-network";
import type { DataLine } from "../app/ui/network-geometry";
import type { ServiceDayType, TimetableData } from "../lib/core-api";

const LINES: DataLine[] = [
  {
    lineId: "line-1",
    designation: "Line 1",
    stops: [
      { stopId: "stop-a", name: "Alpha" },
      { stopId: "stop-b", name: "Bravo" },
    ],
    directions: [
      { directionId: "outbound", originLabel: "Alpha", destinationLabel: "Bravo", stops: [{ stopId: "stop-a", name: "Alpha" }, { stopId: "stop-b", name: "Bravo" }] },
      { directionId: "return", originLabel: "Bravo", destinationLabel: "Alpha", stops: [{ stopId: "stop-b", name: "Bravo" }, { stopId: "stop-a", name: "Alpha" }] },
    ],
  },
];

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("trial network store", () => {
  it("keeps the changed directions in the browser and clears them", () => {
    expect(readTrialNetwork()).toEqual({});
    writeTrialNetwork({ "line-1|outbound": [{ stopId: "stop-a", name: "Alpha" }, { stopId: "trial-new-1", name: "Echo" }] });
    expect(readTrialNetwork()).toEqual({ "line-1|outbound": [{ stopId: "stop-a", name: "Alpha" }, { stopId: "trial-new-1", name: "Echo" }] });
    clearTrialNetwork();
    expect(readTrialNetwork()).toEqual({});
  });

  it("ignores unreadable data", () => {
    window.localStorage.setItem("metro.staff.trialNetwork", "not json");
    expect(readTrialNetwork()).toEqual({});
  });

  it("replaces the stops of the changed directions, and the line's map stops when its first direction changed", () => {
    const trial = { "line-1|outbound": [{ stopId: "stop-a", name: "Alpha" }, { stopId: "trial-new-1", name: "Echo" }, { stopId: "stop-b", name: "Bravo" }] };
    const [line] = withTrialNetwork(LINES, trial);
    expect(line.stops.map((stop) => stop.name)).toEqual(["Alpha", "Echo", "Bravo"]);
    expect(line.directions?.[0].stops.map((stop) => stop.name)).toEqual(["Alpha", "Echo", "Bravo"]);
    expect(line.directions?.[1].stops.map((stop) => stop.name)).toEqual(["Bravo", "Alpha"]);
    expect(withTrialNetwork(LINES, {})).toEqual(LINES);
  });
});

describe("home map with trial changes", () => {
  it("draws a stop added in trial mode, says the changes are a trial, and asks no times for it", async () => {
    writeTrialNetwork({ "line-1|outbound": [{ stopId: "stop-a", name: "Alpha" }, { stopId: "trial-new-1", name: "Echo" }, { stopId: "stop-b", name: "Bravo" }] });
    const fetchMock = vi.fn(async (url: string) =>
      url === "/api/network" ? new Response(JSON.stringify({ lines: LINES }), { status: 200 }) : new Promise<Response>(() => {}),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<NetworkMapSection />);

    const stops = await screen.findByRole("list", { name: "Stops" });
    const echo = within(stops).getByRole("button", { name: "Echo" });
    expect(screen.getByText(/trial changes/i)).toBeInTheDocument();

    await act(async () => echo.click());
    expect(screen.getByText(/Trial stop: it is not saved/)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("trial-new-1"))).toBe(false);
  });

  it("asks the next departures of a trial stop with the trial timetables when there are some", async () => {
    writeTrialNetwork(
      { "line-1|outbound": [{ stopId: "stop-a", name: "Alpha" }, { stopId: "trial-new-1", name: "Echo" }, { stopId: "stop-b", name: "Bravo" }] },
      {
        "line-1|outbound|WEEKDAY": {
          lineId: "line-1",
          directionId: "outbound",
          serviceDayType: "WEEKDAY",
          trips: [{ tripId: "t1", stops: [{ stopId: "trial-new-1", name: "Echo", scheduledTime: "07:03", dayOffset: 0 }] }],
        },
      },
    );
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) =>
      url === "/api/network" && !init?.method ? new Response(JSON.stringify({ lines: LINES }), { status: 200 }) : new Promise<Response>(() => {}),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<NetworkMapSection />);
    const stops = await screen.findByRole("list", { name: "Stops" });
    await act(async () => within(stops).getByRole("button", { name: "Echo" }).click());

    const asked = fetchMock.mock.calls.find(([url]) => String(url) === "/api/departures");
    expect(asked).toBeDefined();
    const init = asked![1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toMatchObject({ stopId: "trial-new-1", timetables: [{ lineId: "line-1", directionId: "outbound" }] });
  });

  it("shows the saved network when there are no trial changes", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url === "/api/network" ? new Response(JSON.stringify({ lines: LINES }), { status: 200 }) : new Promise<Response>(() => {}))));
    render(<NetworkMapSection />);
    const stops = await screen.findByRole("list", { name: "Stops" });
    expect(within(stops).queryByRole("button", { name: "Echo" })).toBeNull();
    expect(screen.queryByText(/trial changes/i)).toBeNull();
  });
});

// 2026-12-03, @hramos08: "when I go to the timetables I can't see what was changed, and the new stops are not there".
describe("timetables page with trial changes", () => {
  const STOPS = [
    { stopId: "stop-a", name: "Alpha", lineIds: ["line-1"] },
    { stopId: "stop-b", name: "Bravo", lineIds: ["line-1"] },
  ];
  const DIRECTIONS = [
    { lineId: "line-1", directionId: "outbound", stops: [{ stopId: "stop-a", name: "Alpha" }, { stopId: "stop-b", name: "Bravo" }] },
    { lineId: "line-1", directionId: "return", stops: [{ stopId: "stop-b", name: "Bravo" }, { stopId: "stop-a", name: "Alpha" }] },
  ];
  const planner = (initialFrom: string | null = null, initialTo: string | null = null) =>
    render(
      <JourneyPlanner
        intro={null}
        lines={[{ lineId: "line-1", designation: "Line 1", colour: "red" }]}
        stops={STOPS}
        directions={DIRECTIONS}
        quick={[]}
        initialFrom={initialFrom}
        initialTo={initialTo}
      />,
    );
  const optionsOf = (label: string) =>
    within(screen.getByRole("combobox", { name: label })).getAllByRole("option").map((option) => option.textContent);
  const timetable = (serviceDayType: ServiceDayType): TimetableData => ({
    lineId: "line-1",
    directionId: "outbound",
    serviceDayType,
    source: null,
    trips: [{ tripId: "t1", stops: [{ stopId: "stop-a", name: "Alpha", scheduledTime: "08:00:00", dayOffset: 0 }, { stopId: "trial-new-1", name: "Echo", scheduledTime: "08:03:00", dayOffset: 0 }] }],
  });

  beforeEach(() => vi.stubGlobal("scrollTo", vi.fn()));

  it("lists the stops added in trial mode, leaves out the removed ones and says what changed", () => {
    writeTrialNetwork({ "line-1|outbound": [{ stopId: "stop-a", name: "Alpha" }, { stopId: "trial-new-1", name: "Echo" }] });
    planner();

    // Bravo is still on the return direction, which was not changed.
    expect(optionsOf("From")).toEqual(["Choose a stop", "Alpha", "Bravo", "Echo (trial stop)"]);
    // Once both directions leave it out, it is gone.
    act(() =>
      writeTrialNetwork({
        "line-1|outbound": [{ stopId: "stop-a", name: "Alpha" }, { stopId: "trial-new-1", name: "Echo" }],
        "line-1|return": [{ stopId: "trial-new-1", name: "Echo" }, { stopId: "stop-a", name: "Alpha" }],
      }),
    );
    expect(optionsOf("From")).toEqual(["Choose a stop", "Alpha", "Echo (trial stop)"]);
    const notice = screen.getByRole("note", { name: "Trial changes" });
    expect(notice).toHaveTextContent("Line 1: added Echo; removed Bravo.");
    expect(notice).toHaveTextContent(/kept in this browser only; nothing was saved/);
  });

  it("starts from a trial stop opened from the map", () => {
    writeTrialNetwork({ "line-1|outbound": [{ stopId: "stop-a", name: "Alpha" }, { stopId: "trial-new-1", name: "Echo" }] });
    planner("trial-new-1");
    expect((screen.getByRole("combobox", { name: "From" }) as HTMLSelectElement).value).toBe("trial-new-1");
  });

  it("asks the trips with the trial times of the chosen service day", async () => {
    writeTrialNetwork(
      { "line-1|outbound": [{ stopId: "stop-a", name: "Alpha" }, { stopId: "trial-new-1", name: "Echo" }] },
      {
        "line-1|outbound|WEEKDAY": timetable("WEEKDAY"),
        "line-1|outbound|SATURDAY": timetable("SATURDAY"),
        "line-1|outbound|SUNDAY_OR_HOLIDAY": timetable("SUNDAY_OR_HOLIDAY"),
      },
    );
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => new Response(JSON.stringify({ message: "x", url, method: init?.method }), { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    planner("stop-a", "trial-new-1");

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1];
    expect(url).toBe("/api/journeys");
    expect(init?.method).toBe("POST");
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject({ from: "stop-a", to: "trial-new-1" });
    expect(body.timetables).toHaveLength(1);
    expect(body.timetables[0].serviceDayType).toBe(body.day);
    expect(screen.getByRole("note", { name: "Trial changes" })).toHaveTextContent(/trips use your trial times/);
  });

  it("asks core's trips as before when there are no trial changes", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => new Response(JSON.stringify({ message: "x", url, method: init?.method }), { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    planner("stop-a", "stop-b");

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/^\/api\/journeys\?/);
    expect(fetchMock.mock.calls[0][1]?.method).toBeUndefined();
    expect(screen.queryByRole("note", { name: "Trial changes" })).toBeNull();
    expect(optionsOf("From")).toEqual(["Choose a stop", "Alpha", "Bravo"]);
  });
});
