import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LineTimetableView } from "../app/LineTimetableView";
import LineTimetablePage from "../app/lines/[lineId]/timetables/page";
import { getLineTimetable, getLines } from "../lib/core-api";
import { getDisruptionEffects } from "../lib/disruptions-api";
import type { Effects } from "../lib/disruption-effects";

vi.mock("../lib/core-api", async (original) => ({
  ...(await original<typeof import("../lib/core-api")>()),
  getLines: vi.fn(),
  getLineTimetable: vi.fn(),
}));
// Feature 004: the effects of disruptions.
vi.mock("../lib/disruptions-api", () => ({ getDisruptionEffects: vi.fn() }));

afterEach(cleanup);

const line = {
  lineId: "line-1",
  designation: "República to Serpins",
  directions: [
    { directionId: "outbound", originLabel: "República", destinationLabel: "Serpins" },
    { directionId: "inbound", originLabel: "Serpins", destinationLabel: "República" },
  ],
};

describe("passenger timetable view", () => {
  it("offers direction and service-day selections and clearly labels synthetic trip times", () => {
    render(
      <LineTimetableView
        line={line}
        directionId="outbound"
        serviceDayType="WEEKDAY"
        result={{
          kind: "success",
          data: {
            lineId: "line-1",
            directionId: "outbound",
            serviceDayType: "WEEKDAY",
            source: { documentName: "Synthetic test data (not official)", url: "https://example.test/synthetic-timetable" },
            trips: [{
              tripId: "trip-1",
              stops: [
                { stopId: "stop-a", name: "República", scheduledTime: "23:50", dayOffset: 0 },
                { stopId: "stop-b", name: "Serpins", scheduledTime: "00:10", dayOffset: 1 },
              ],
            }],
          },
        }}
      />,
    );

    expect(screen.getByLabelText("Direction")).toHaveValue("outbound");
    expect(screen.getByLabelText("Service day")).toHaveValue("WEEKDAY");
    expect(screen.getByRole("link", { name: "Synthetic test data (not official)" })).toHaveAttribute(
      "href",
      "https://example.test/synthetic-timetable",
    );
    expect(screen.getByText("República: 23:50")).toBeInTheDocument();
    expect(screen.getByText("Serpins: 00:10 (+1 day)")).toBeInTheDocument();
  });

  it("clearly reports a valid selection with no published trips", () => {
    render(
      <LineTimetableView
        line={line}
        directionId="outbound"
        serviceDayType="SUNDAY_OR_HOLIDAY"
        result={{
          kind: "success",
          data: {
            lineId: "line-1",
            directionId: "outbound",
            serviceDayType: "SUNDAY_OR_HOLIDAY",
            trips: [],
          },
        }}
      />,
    );

    expect(screen.getByText("No service is published for the selected direction and service-day category."))
      .toBeInTheDocument();
  });

  it("shows timetable unavailability separately from no service", () => {
    render(<LineTimetableView line={line} result={{ kind: "unavailable" }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("temporarily unavailable");
  });
});

describe("disruptions in the line timetable (feature 004, T025)", () => {
  const data = {
    lineId: "line-1",
    directionId: "outbound",
    serviceDayType: "WEEKDAY" as const,
    source: null,
    trips: ["trip-1", "trip-2", "trip-3"].map((tripId) => ({
      tripId,
      stops: [
        { stopId: "a", name: "República", scheduledTime: "23:50", dayOffset: 0 },
        { stopId: "b", name: "Mercado", scheduledTime: "23:55", dayOffset: 0 },
        { stopId: "c", name: "Serpins", scheduledTime: "00:10", dayOffset: 1 },
      ],
    })),
  };
  const effects: Effects = {
    serviceDate: "2026-11-30",
    disruptions: [
      { disruptionId: "d1", type: "DELAY", periodStart: "2026-11-30T20:00:00Z", periodEnd: "2026-12-01T00:00:00Z", notice: "Slow." },
      { disruptionId: "d2", type: "CANCELLATION", periodStart: "2026-11-30T20:00:00Z", periodEnd: "2026-12-01T00:00:00Z", notice: "No driver." },
    ],
    trips: [
      { tripId: "trip-1", cancelled: false, delayMinutes: 10, notServedStopIds: ["b"], disruptionIds: ["d1"] },
      { tripId: "trip-2", cancelled: true, delayMinutes: null, notServedStopIds: [], disruptionIds: ["d1", "d2"] },
    ],
    stops: [],
  };
  const page = (serviceDayType: string) =>
    LineTimetablePage({
      params: Promise.resolve({ lineId: "line-1" }),
      searchParams: Promise.resolve({ directionId: "outbound", serviceDayType }),
    });
  const texts = () => within(screen.getByRole("list", { name: "Scheduled trips" })).getAllByRole("listitem").filter((item) => item.querySelector("h2")).map((item) => item.textContent ?? "");

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T21:00:00Z")); // Monday
    vi.mocked(getLines).mockResolvedValue({ kind: "success", data: [line] });
    vi.mocked(getLineTimetable).mockResolvedValue({ kind: "success", data });
    vi.mocked(getDisruptionEffects).mockReset().mockResolvedValue(effects);
  });

  afterEach(() => vi.useRealTimers());

  it("marks the trips of today's category and leaves the others as scheduled", async () => {
    render(await page("WEEKDAY"));
    const [delayed, cancelled, normal] = texts();

    expect(vi.mocked(getDisruptionEffects)).toHaveBeenCalledWith("2026-11-30");
    expect(delayed).toContain("República: 23:50");
    expect(delayed).toContain("Expected 00:00 (+1 day)");
    expect(delayed).toContain("Serpins: 00:10 (+1 day) Expected 00:20 (+1 day)");
    expect(delayed).toContain("Not served");
    expect(delayed.match(/Expected/g)).toHaveLength(2);
    expect(delayed).toContain("Slow.");
    expect(cancelled).toContain("Cancelled");
    expect(cancelled).toContain("República: 23:50");
    expect(cancelled).toContain("Slow.");
    expect(cancelled).toContain("No driver.");
    expect(cancelled).not.toContain("Expected");
    expect(normal).not.toMatch(/Expected|Cancelled|Not served|Slow/);
    expect(screen.queryByText(/temporarily unknown/)).not.toBeInTheDocument();
  });

  it("applies nothing to another category, and does not ask", async () => {
    render(await page("SATURDAY"));
    expect(texts().join()).not.toMatch(/Expected|Cancelled|Not served/);
    expect(vi.mocked(getDisruptionEffects)).not.toHaveBeenCalled();
    expect(screen.queryByText(/temporarily unknown/)).not.toBeInTheDocument();
  });

  it("uses the day in Lisbon", async () => {
    vi.setSystemTime(new Date("2027-07-02T23:30:00Z")); // Saturday there
    render(await page("SATURDAY"));
    expect(vi.mocked(getDisruptionEffects)).toHaveBeenCalledWith("2027-07-03");
  });

  it("shows the schedule and the warning when the effects are unknown", async () => {
    vi.mocked(getDisruptionEffects).mockResolvedValue(null);
    render(await page("WEEKDAY"));
    expect(screen.getByText("Service changes are temporarily unknown.")).toBeInTheDocument();
    expect(texts()).toHaveLength(3);
    expect(texts().join()).not.toMatch(/Expected|Cancelled|Not served/);
  });
});
