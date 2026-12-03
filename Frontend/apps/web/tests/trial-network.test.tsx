// Trial changes to the network kept in the browser (2026-12-03, @hramos08): nothing is saved in core, but the
// staff editor keeps them when staff come back, and the home map on that browser shows them.
import { act, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NetworkMapSection from "../app/NetworkMapSection";
import { clearTrialNetwork, readTrialNetwork, withTrialNetwork, writeTrialNetwork } from "../lib/trial-network";
import type { DataLine } from "../app/ui/network-geometry";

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

  it("shows the saved network when there are no trial changes", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url === "/api/network" ? new Response(JSON.stringify({ lines: LINES }), { status: 200 }) : new Promise<Response>(() => {}))));
    render(<NetworkMapSection />);
    const stops = await screen.findByRole("list", { name: "Stops" });
    expect(within(stops).queryByRole("button", { name: "Echo" })).toBeNull();
    expect(screen.queryByText(/trial changes/i)).toBeNull();
  });
});
