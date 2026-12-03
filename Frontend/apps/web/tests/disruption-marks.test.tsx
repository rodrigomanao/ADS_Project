// Feature 004 T024: how disruptions are marked for passengers (FR-012 to FR-016, FR-019; RNF-18).
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Cancelled, ExpectedTime, Notices, NotServed, ServiceChangesUnknown, StopNotServed } from "../app/ui/DisruptionMarks";
import { expectedTime, stopMark, tripMarks, type Effects, type TripMarks } from "../lib/disruption-effects";

const effects: Effects = {
  serviceDate: "2026-12-03",
  disruptions: [
    { disruptionId: "d1", type: "DELAY", periodStart: "2026-12-03T10:00:00Z", periodEnd: "2026-12-03T12:00:00Z", notice: "Slow." },
    { disruptionId: "d2", type: "STOP", periodStart: "2026-12-03T10:00:00Z", periodEnd: "2026-12-03T12:00:00Z", notice: null },
    { disruptionId: "d3", type: "DIVERSION", periodStart: "2026-12-03T10:00:00Z", periodEnd: "2026-12-03T13:00:00Z", notice: "<b>Road</b> works." },
  ],
  trips: [
    { tripId: "late", cancelled: false, delayMinutes: 10, notServedStopIds: ["b"], disruptionIds: ["d1", "d2", "d3"] },
    { tripId: "gone", cancelled: true, delayMinutes: null, notServedStopIds: [], disruptionIds: ["d1"] },
  ],
  stops: [
    { stopId: "b", lineId: null, until: "2026-12-03T12:00:00Z", disruptionIds: ["d2"] },
    { stopId: "b", lineId: "line-1", until: "2026-12-03T13:00:00Z", disruptionIds: ["d3"] },
  ],
};
const marks = (change: Partial<TripMarks> = {}): TripMarks => ({ cancelled: false, delayMinutes: 10, notServedStopIds: [], notices: [], ...change });

describe("marks of a trip and of a stop", () => {
  it("joins the effect of the trip with every notice", () => {
    expect(tripMarks(effects, "late")).toEqual({
      cancelled: false,
      delayMinutes: 10,
      notServedStopIds: ["b"],
      notices: ["Slow.", "<b>Road</b> works."],
    });
    expect(tripMarks(effects, "other")).toBeUndefined();
    expect(tripMarks(null, "late")).toBeUndefined();
  });

  it("joins what affects the stop on the line, until the last end", () => {
    expect(stopMark(effects, "line-1", "b")).toEqual({ until: "2026-12-03T13:00:00Z", notices: ["<b>Road</b> works."] });
    expect(stopMark(effects, "line-2", "b")).toEqual({ until: "2026-12-03T12:00:00Z", notices: [] });
    expect(stopMark(effects, "line-1", "a")).toBeUndefined();
    expect(stopMark(null, "line-1", "b")).toBeUndefined();
  });

  it("adds the delay, over midnight too", () => {
    expect(expectedTime("08:00", 0, 10)).toEqual({ time: "08:10", dayOffset: 0 });
    expect(expectedTime("23:55", 0, 10)).toEqual({ time: "00:05", dayOffset: 1 });
    expect(expectedTime("00:30", 1, 180)).toEqual({ time: "03:30", dayOffset: 1 });
  });
});

describe("marks in words", () => {
  it("shows the expected time only of a delayed call that is served", () => {
    const { rerender, container } = render(<ExpectedTime marks={marks()} stopId="a" time="23:55" />);
    expect(container).toHaveTextContent("Expected 00:05 (+1 day)");
    for (const none of [undefined, marks({ delayMinutes: null }), marks({ cancelled: true }), marks({ notServedStopIds: ["a"] })]) {
      rerender(<ExpectedTime marks={none} stopId="a" time="08:00" />);
      expect(container).toBeEmptyDOMElement();
    }
  });

  it("says Cancelled and Not served in text, not by colour alone", () => {
    render(
      <>
        <Cancelled marks={marks({ cancelled: true })} />
        <Cancelled marks={marks()} />
        <NotServed marks={marks({ notServedStopIds: ["b"] })} stopId="b" />
        <NotServed marks={marks({ notServedStopIds: ["b"] })} stopId="a" />
      </>,
    );
    expect(screen.getAllByText("Cancelled")).toHaveLength(1);
    expect(screen.getAllByText("Not served")).toHaveLength(1);
  });

  it("shows every notice as text", () => {
    const { container } = render(<Notices notices={["Slow.", "<b>Road</b> works."]} />);
    expect(screen.getByText("<b>Road</b> works.")).toBeInTheDocument();
    expect(container.querySelector("b")).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("says until when a stop is not served, in Lisbon time", () => {
    render(<StopNotServed mark={{ until: "2026-07-03T12:00:00Z", notices: ["Works."] }} />);
    expect(screen.getByText(/Not served until 3 Jul.*13:00/)).toBeInTheDocument();
    expect(screen.getByText("Works.")).toBeInTheDocument();
  });

  it("says when service changes are unknown", () => {
    render(<ServiceChangesUnknown />);
    expect(screen.getByRole("status")).toHaveTextContent("Service changes are temporarily unknown.");
  });
});
