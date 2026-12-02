// Feature 004 T026, T027: marks in the stop card and in the journey planner (FR-012 to FR-016, FR-019, FR-020).
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StationDepartures } from "../app/StationDepartures";
import { JourneyPlanner } from "../app/timetables/JourneyPlanner";
import type { TripMarks } from "../lib/disruption-effects";

const marks = (change: Partial<TripMarks>): TripMarks => ({ cancelled: false, delayMinutes: null, notServedStopIds: [], notices: ["Slow."], ...change });
const answer = (body: unknown) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })));

beforeEach(() => vi.stubGlobal("scrollTo", vi.fn()));
afterEach(() => vi.unstubAllGlobals());

describe("stop card", () => {
  const departure = (tripId: string, time: string, more: object = {}) => ({
    lineId: "line-1", designation: "Line 1", directionId: "outbound", tripId, destination: "Serpins", time, inMinutes: 5, serviceDate: "2026-11-30", ...more,
  });
  const show = (body: object) => {
    answer({ stopId: "cb", serviceDay: "WEEKDAY", changesUnknown: false, ...body });
    render(<StationDepartures stopId="cb" colours={{}} />);
  };

  it("shows both times, Cancelled and Not served, with notices", async () => {
    show({
      departures: [
        departure("a", "23:55", { marks: marks({ delayMinutes: 10 }) }),
        departure("b", "08:10", { marks: marks({ cancelled: true, notices: ["No driver."] }) }),
        departure("c", "08:20", { marks: marks({ notServedStopIds: ["cb"], delayMinutes: 5, notices: [] }) }),
        departure("d", "08:30"),
      ],
    });
    await screen.findByText("23:55");
    const rows = (await screen.findAllByRole("listitem")).filter((row) => row.className.includes("departures__row")).map((row) => row.textContent);
    expect(rows[0]).toContain("23:55");
    expect(rows[0]).toContain("Expected 00:05");
    expect(rows[0]).toContain("Slow.");
    expect(rows[1]).toContain("Cancelled");
    expect(rows[1]).toContain("No driver.");
    expect(rows[1]).not.toMatch(/Expected|in 5 min/);
    expect(rows[2]).toContain("Not served");
    expect(rows[2]).not.toMatch(/Expected|in 5 min/);
    expect(rows[3]).not.toMatch(/Expected|Cancelled|Not served/);
    expect(screen.queryByText(/temporarily unknown/)).not.toBeInTheDocument();
  });

  it("warns when service changes are unknown, with and without departures", async () => {
    show({ departures: [], changesUnknown: true });
    expect(await screen.findByText("Service changes are temporarily unknown.")).toBeInTheDocument();
    expect(screen.getByText(/No more departures/)).toBeInTheDocument();
  });
});

describe("journey planner", () => {
  const leg = (tripId: string, more: object = {}) => ({
    lineId: "line-1", designation: "Line 1", directionId: "outbound", tripId, destination: "Serpins",
    stops: ["08:00", "08:05", "08:10", "08:15", "08:20", "08:25"].map((time, n) => ({ stopId: `s${n}`, name: `Stop ${n}`, time })),
    ...more,
  });
  const show = async (legs: object[], changesUnknown = false) => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const query = new URL(url, "http://localhost").searchParams;
      return new Response(JSON.stringify({
        from: query.get("from"), to: query.get("to"), serviceDay: query.get("day"), after: query.get("after"), changesUnknown,
        journeys: legs.map((item, n) => ({ legs: [item], departure: "08:00", arrival: "08:25", departs: 480 + n, arrives: 505 + n, minutes: 25, changes: 0 })),
      }), { status: 200 });
    }));
    render(<JourneyPlanner intro={null} lines={[]} stops={[{ stopId: "s0", name: "Stop 0", lineIds: [] }, { stopId: "s5", name: "Stop 5", lineIds: [] }]} quick={[]} initialFrom="s0" initialTo="s5" />);
    const buttons = await screen.findAllByRole("button", { expanded: false });
    buttons.forEach((button) => fireEvent.click(button));
    return buttons.map((button) => button.closest("li")!);
  };

  it("marks the expected times of a delayed journey in its summary and at each stop", async () => {
    const [card] = await show([leg("a", { marks: marks({ delayMinutes: 10 }) })]);
    const summary = card.querySelector(".journey__summary")!.textContent!;
    expect(summary).toContain("08:00");
    expect(summary).toContain("Expected 08:10");
    expect(summary).toContain("Expected 08:35");
    expect(card.querySelector(".journey__leg")!.textContent).toContain("Expected 08:10");
    expect(card).toHaveTextContent("Slow.");
  });

  it("keeps a cancelled journey, marked, without expected times or a wait", async () => {
    const [card, normal] = await show([leg("a", { marks: marks({ cancelled: true }) }), leg("b")]);
    expect(card.querySelector(".journey__summary")).toHaveTextContent("Cancelled");
    expect(card).not.toHaveTextContent("Expected");
    expect(card.querySelector(".journey__wait")).toBeNull();
    expect(normal).not.toHaveTextContent(/Expected|Cancelled|Not served|Slow/);
  });

  it("shows a stop in between that is not served, and an end in the summary", async () => {
    const [between, end] = await show([
      leg("a", { marks: marks({ notServedStopIds: ["s2"] }) }),
      leg("b", { marks: marks({ notServedStopIds: ["s5"], delayMinutes: 5 }) }),
    ]);
    expect([...between.querySelectorAll("li")].find((row) => row.textContent?.includes("Stop 2"))).toHaveTextContent("Not served");
    expect(end.querySelector(".journey__summary")).toHaveTextContent("Not served");
    expect(end.querySelector(".journey__summary")).toHaveTextContent("Expected 08:05");
    expect(end.querySelector(".journey__summary")).not.toHaveTextContent("Expected 08:30");
  });

  it("warns when service changes are unknown", async () => {
    await show([leg("a")], true);
    expect(screen.getByText("Service changes are temporarily unknown.")).toBeInTheDocument();
  });
});
