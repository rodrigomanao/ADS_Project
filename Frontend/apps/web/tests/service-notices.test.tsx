// Feature 004 on the home page (request of 2026-12-03): today's notices in the map card, closed stretches on the map,
// and the 24-hour time field of the staff form.
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getLineTimetable, getLines } from "../lib/core-api";
import type { Effects } from "../lib/disruption-effects";
import { getDisruptionEffects } from "../lib/disruptions-api";
import { clearTimetableCache } from "../lib/timetable-cache";
import { closedSegments } from "../app/MapClosures";
import { ServiceNotices } from "../app/ServiceNotices";
import TimeField, { shiftTime } from "../app/ui/TimeField";
import { layoutNetwork } from "../app/ui/network-geometry";

vi.mock("../lib/core-api", async (original) => ({
  ...(await original<typeof import("../lib/core-api")>()),
  getLines: vi.fn(),
  getLineTimetable: vi.fn(),
}));
vi.mock("../lib/disruptions-api", async (original) => ({
  ...(await original<typeof import("../lib/disruptions-api")>()),
  getDisruptionEffects: vi.fn(),
}));

afterEach(() => {
  vi.useRealTimers();
  clearTimetableCache();
});

const known = (disruptionId: string, type: string, periodEnd = "2026-12-03T18:00:00Z") => ({
  disruptionId,
  type,
  periodStart: "2026-12-03T09:00:00Z",
  periodEnd,
  notice: null,
});

describe("GET /api/network/notices", () => {
  const setup = (effects: Effects | null) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T10:00:00Z")); // Thursday
    vi.mocked(getDisruptionEffects).mockResolvedValue(effects);
    vi.mocked(getLines).mockResolvedValue({
      kind: "success",
      data: [{ lineId: "line-2", designation: "Coimbra-B – Serpins", directions: [{ directionId: "outbound", originLabel: "A", destinationLabel: "B" }] }],
    });
    vi.mocked(getLineTimetable).mockImplementation(async (lineId, directionId, serviceDayType) => ({
      kind: "success",
      data: { lineId, directionId, serviceDayType, source: null, trips: [{ tripId: "t-1", stops: [] }, { tripId: "t-2", stops: [] }] },
    }));
  };

  it("names the lines from the trips, keeps each disruption's own stops, and puts closures first", async () => {
    setup({
      serviceDate: "2026-12-03",
      disruptions: [known("delay", "DELAY"), known("stop", "STOP"), known("old", "DELAY", "2026-12-03T09:30:00Z")],
      // The trip effect adds up every disruption: its stop not served belongs to the closure, not to the delay.
      trips: [{ tripId: "t-1", cancelled: false, delayMinutes: 10, notServedStopIds: ["po"], disruptionIds: ["delay", "stop"] }],
      stops: [{ stopId: "po", lineId: null, until: "2026-12-03T18:00:00Z", disruptionIds: ["stop"] }],
    });
    const { GET } = await import("../app/api/network/notices/route");

    const body = await (await GET()).json();

    expect(body.notices.map((notice: { disruptionId: string }) => notice.disruptionId)).toEqual(["stop", "delay"]);
    expect(body.notices[0]).toMatchObject({ type: "STOP", lineIds: [], stopIds: ["po"] });
    expect(body.notices[1]).toMatchObject({ type: "DELAY", lineIds: ["line-2"], stopIds: [], delayedTrips: 1, delayMinutes: 10 });
    expect(body.closed).toEqual([{ stopId: "po", lineId: null, until: "2026-12-03T18:00:00Z" }]);
  });

  it("leaves out a delay that a cancellation of the same trips replaced", async () => {
    // core keeps both ids on the trip, but the trip is cancelled and its delay cleared: passengers see no delay.
    setup({
      serviceDate: "2026-12-03",
      disruptions: [known("delay", "DELAY"), known("cancel", "CANCELLATION")],
      trips: [
        { tripId: "t-1", cancelled: true, delayMinutes: null, notServedStopIds: [], disruptionIds: ["delay", "cancel"] },
        { tripId: "t-2", cancelled: true, delayMinutes: null, notServedStopIds: [], disruptionIds: ["delay", "cancel"] },
      ],
      stops: [],
    });
    const { GET } = await import("../app/api/network/notices/route");

    const body = await (await GET()).json();

    expect(body.notices).toHaveLength(1);
    expect(body.notices[0]).toMatchObject({ disruptionId: "cancel", type: "CANCELLATION", cancelledTrips: 2 });
  });

  it("keeps a delay for the trips a cancellation did not replace", async () => {
    setup({
      serviceDate: "2026-12-03",
      disruptions: [known("delay", "DELAY"), known("cancel", "CANCELLATION")],
      trips: [
        { tripId: "t-1", cancelled: true, delayMinutes: null, notServedStopIds: [], disruptionIds: ["delay", "cancel"] },
        { tripId: "t-2", cancelled: false, delayMinutes: 5, notServedStopIds: [], disruptionIds: ["delay"] },
      ],
      stops: [],
    });
    const { GET } = await import("../app/api/network/notices/route");

    const body = await (await GET()).json();

    expect(body.notices.map((notice: { disruptionId: string }) => notice.disruptionId)).toEqual(["cancel", "delay"]);
    expect(body.notices[1]).toMatchObject({ delayedTrips: 1, delayMinutes: 5, cancelledTrips: 0 });
  });

  it("answers 503 when core cannot say what changes today", async () => {
    setup(null);
    const { GET } = await import("../app/api/network/notices/route");
    expect((await GET()).status).toBe(503);
  });
});

describe("closed stretches on the map", () => {
  const layout = layoutNetwork([
    {
      lineId: "line-1",
      designation: "República – Serpins",
      stops: ["a", "b", "c", "d", "e", "f"].map((stopId) => ({ stopId, name: stopId.toUpperCase() })),
    },
  ]);
  const until = "2026-12-03T18:00:00Z";

  it("draws a stretch only where two or more consecutive stops are closed for that line", () => {
    const segments = closedSegments(layout, [
      { stopId: "b", lineId: "line-1", until },
      { stopId: "c", lineId: null, until },
      { stopId: "d", lineId: "line-1", until },
      { stopId: "f", lineId: "line-1", until }, // alone: marked on its button, no stretch
    ]);
    expect(segments.map((segment) => segment.key)).toEqual(["line-1-b-d"]);
    expect(segments[0].d).toMatch(/^M[\d.]+ [\d.]+ L/);
  });

  it("ignores stops closed for another line", () => {
    expect(closedSegments(layout, [{ stopId: "b", lineId: "line-9", until }, { stopId: "c", lineId: "line-9", until }])).toEqual([]);
  });
});

describe("service notices in the map card", () => {
  const lines = [{ lineId: "line-1", designation: "República – Serpins", colour: "red" }];
  const name = (stopId: string) => ({ ar: "Arregaça", nm: "Norton de Matos" })[stopId] ?? stopId;

  it("says good service when nothing changes, and says so when it cannot be known", () => {
    const { rerender } = render(
      <ServiceNotices load={{ kind: "ready", answer: { serviceDate: "2026-12-03", notices: [], closed: [] } }} lines={lines} stopName={name} />,
    );
    expect(screen.getByText("Good service on all lines.")).toBeInTheDocument();
    rerender(<ServiceNotices load={{ kind: "unavailable" }} lines={lines} stopName={name} />);
    expect(screen.getByText(/temporarily unavailable/i)).toBeInTheDocument();
  });

  it("lists each notice with its type, lines, what it does and its text", () => {
    render(
      <ServiceNotices
        load={{
          kind: "ready",
          answer: {
            serviceDate: "2026-12-03",
            closed: [],
            notices: [
              {
                disruptionId: "d",
                type: "DIVERSION",
                periodStart: "2026-12-03T09:00:00Z",
                periodEnd: "2026-12-03T18:00:00Z",
                notice: "Road works.",
                lineIds: ["line-1"],
                stopIds: ["ar", "nm"],
                cancelledTrips: 0,
                delayedTrips: 0,
                delayMinutes: null,
              },
            ],
          },
        }}
        lines={lines}
        stopName={name}
      />,
    );
    const list = screen.getByRole("list", { name: "Service notices today" });
    expect(list).toHaveTextContent("Diversion");
    expect(list).toHaveTextContent("República – Serpins");
    expect(list).toHaveTextContent("Not serving Arregaça, Norton de Matos");
    expect(list).toHaveTextContent("Road works.");
  });
});

describe("TimeField", () => {
  function Field() {
    const [value, setValue] = useState("08:00");
    return <TimeField label="Start time" value={value} onChange={setValue} />;
  }

  it("reads typed digits as a 24-hour time and steps by 15 minutes", () => {
    render(<Field />);
    const input = screen.getByLabelText("Start time");

    fireEvent.change(input, { target: { value: "930" } });
    fireEvent.blur(input);
    expect(input).toHaveValue("09:30");

    fireEvent.click(screen.getByRole("button", { name: "Start time: 15 minutes later" }));
    expect(input).toHaveValue("09:45");
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input).toHaveValue("09:40");
  });

  it("wraps round midnight", () => {
    expect(shiftTime("23:50", 15)).toBe("00:05");
    expect(shiftTime("00:05", -15)).toBe("23:50");
  });
});
