import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvailableLines } from "../app/AvailableLines";
import { LineStopsView } from "../app/LineStopsView";
import LineStopsPage from "../app/lines/[lineId]/stops/page";
import { getLineStops } from "../lib/core-api";
import { getDisruptionEffects } from "../lib/disruptions-api";
import type { Effects } from "../lib/disruption-effects";

// Feature 004: the effects of disruptions.
vi.mock("../lib/disruptions-api", () => ({ getDisruptionEffects: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ordered stops passenger flow", () => {
  it("offers a View stops link for each available line", () => {
    render(
      <AvailableLines
        result={{
          kind: "success",
          data: [
            {
              lineId: "line-1",
              designation: "Line 1",
              directions: [{ directionId: "outbound", originLabel: "A", destinationLabel: "B" }],
            },
            {
              lineId: "line-2",
              designation: "Line 2",
              directions: [{ directionId: "return", originLabel: "B", destinationLabel: "A" }],
            },
          ],
        }}
      />,
    );

    // One action per line; the direction is chosen in the dialog or on the stops page (2026-12-01).
    const links = screen.getAllByRole("link", { name: /View stops for/ });
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/lines/line-1/stops", "/lines/line-2/stops"]);
  });

  it("loads and shows only the selected line's stops in the returned order", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            lineId: "line-1",
            directionId: "outbound",
            stops: [
              { stopId: "stop-central", name: "Central Station" },
              { stopId: "stop-museum", name: "Museum" },
              { stopId: "stop-university", name: "University" },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            lineId: "line-2",
            directionId: "return",
            stops: [
              { stopId: "stop-central", name: "Central Station" },
              { stopId: "stop-harbour", name: "Harbour" },
            ],
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    const lineOne = {
      lineId: "line-1",
      designation: "Line 1",
      directions: [{ directionId: "outbound", originLabel: "A", destinationLabel: "B" }],
    };
    const lineTwo = {
      lineId: "line-2",
      designation: "Line 2",
      directions: [{ directionId: "return", originLabel: "B", destinationLabel: "A" }],
    };
    const lineOneResult = await getLineStops("line-1", "outbound");
    const firstPage = render(
      <LineStopsView line={lineOne} direction={lineOne.directions[0]} result={lineOneResult} />,
    );

    const firstSequence = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(firstSequence.map((stop) => stop.textContent)).toEqual(["Central Station", "Museum", "University"]);

    firstPage.unmount();
    const lineTwoResult = await getLineStops("line-2", "return");
    render(<LineStopsView line={lineTwo} direction={lineTwo.directions[0]} result={lineTwoResult} />);

    const secondSequence = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(secondSequence.map((stop) => stop.textContent)).toEqual(["Central Station", "Harbour"]);
    expect(screen.queryByText("Museum")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://localhost:8080/api/v2/lines/line-1/stops?directionId=outbound",
      expect.objectContaining({ cache: "no-store", signal: expect.any(AbortSignal) }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "http://localhost:8080/api/v2/lines/line-2/stops?directionId=return",
      expect.objectContaining({ cache: "no-store", signal: expect.any(AbortSignal) }),
    );
  });

  it("distinguishes an empty line, a missing line, and an unavailable service", () => {
    const line = {
      lineId: "line-empty",
      designation: "Empty line",
      directions: [{ directionId: "outbound", originLabel: "A", destinationLabel: "B" }],
    };
    const direction = line.directions[0];
    const { rerender } = render(
      <LineStopsView
        line={line}
        direction={direction}
        result={{ kind: "success", data: { lineId: "line-empty", directionId: "outbound", stops: [] } }}
      />,
    );
    expect(screen.getByText("This direction has no configured stops.")).toBeInTheDocument();

    rerender(<LineStopsView line={line} direction={direction} result={{ kind: "not-found" }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Line or direction was not found.");

    rerender(<LineStopsView line={line} direction={direction} result={{ kind: "unavailable" }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("temporarily unavailable");
  });
});

describe("disruptions in the stops of a line (feature 004, T025)", () => {
  const effects: Effects = {
    serviceDate: "2026-11-30",
    disruptions: [
      { disruptionId: "d1", type: "STOP", periodStart: "2026-11-30T10:00:00Z", periodEnd: "2026-11-30T12:00:00Z", notice: "Fair." },
      { disruptionId: "d2", type: "DIVERSION", periodStart: "2026-11-30T10:00:00Z", periodEnd: "2026-11-30T13:00:00Z", notice: "Works." },
    ],
    trips: [{ tripId: "t", cancelled: false, delayMinutes: null, notServedStopIds: ["c"], disruptionIds: ["d2"] }],
    stops: [
      { stopId: "a", lineId: null, until: "2026-11-30T12:00:00Z", disruptionIds: ["d1"] },
      { stopId: "b", lineId: "line-2", until: "2026-11-30T13:00:00Z", disruptionIds: ["d2"] },
    ],
  };
  const lines = [
    { lineId: "line-1", designation: "Line 1", directions: [{ directionId: "outbound", originLabel: "A", destinationLabel: "C" }] },
    { lineId: "line-2", designation: "Line 2", directions: [{ directionId: "outbound", originLabel: "A", destinationLabel: "C" }] },
    { lineId: "line-3", designation: "Line 3", directions: [] },
  ];
  const stops = [{ stopId: "a", name: "A" }, { stopId: "b", name: "B" }, { stopId: "c", name: "C" }];
  const page = async (lineId: string, directionId?: string) =>
    render(await LineStopsPage({ params: Promise.resolve({ lineId }), searchParams: Promise.resolve({ directionId }) }));
  const item = (name: string) => screen.getAllByRole("listitem").find((found) => found.textContent?.startsWith(name))?.textContent;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T11:00:00Z"));
    vi.mocked(getDisruptionEffects).mockReset().mockResolvedValue(effects);
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const line = /lines\/(line-\d)/.exec(url)?.[1];
      const body = !line ? lines : url.includes("/v1/") ? { lineId: line, stops } : { lineId: line, directionId: "outbound", stops };
      return new Response(JSON.stringify(body), { status: 200 });
    }));
  });

  afterEach(() => vi.useRealTimers());

  it("marks a stop not served now on every line, and a diverted one on its line only", async () => {
    const { unmount } = await page("line-1", "outbound");
    expect(vi.mocked(getDisruptionEffects)).toHaveBeenCalledWith("2026-11-30");
    expect(item("A")).toMatch(/Not served until 30 Nov.*12:00/);
    expect(item("A")).toContain("Fair.");
    expect(item("B")).toBe("B");
    expect(item("C")).toBe("C");
    unmount();

    await page("line-2", "outbound");
    expect(item("A")).toContain("Not served");
    expect(item("B")).toMatch(/Not served until 30 Nov.*13:00/);
    expect(item("C")).toBe("C");
  });

  it("marks the stops of a line without directions too", async () => {
    await page("line-3");
    expect(item("A")).toContain("Not served");
    expect(item("B")).toBe("B");
  });

  it("shows the stops and the warning when the effects are unknown", async () => {
    vi.mocked(getDisruptionEffects).mockResolvedValue(null);
    await page("line-1", "outbound");
    expect(screen.getByText("Service changes are temporarily unknown.")).toBeInTheDocument();
    expect(item("A")).toBe("A");
  });

  it("does not ask to choose a direction", async () => {
    await page("line-1");
    expect(screen.getByText(/Choose a direction/)).toBeInTheDocument();
    expect(screen.queryByText(/temporarily unknown/)).not.toBeInTheDocument();
  });
});
