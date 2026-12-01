// Feature 003 (RF-03, RF-04): next departures at a stop at the local time of Portugal, the service day that
// applies on a date, and journeys between two stops (direct or with one change).
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TimetableData } from "../lib/core-api";
import { getLineTimetable, getLines } from "../lib/core-api";
import { nextDepartures, type LineTimetable } from "../lib/departures";
import { isPublicHoliday, lisbonNow, previousDate, serviceDayOf } from "../lib/service-day";
import { MIN_CHANGE, planJourneys } from "../lib/journeys";
import { clearTimetableCache } from "../lib/timetable-cache";

vi.mock("../lib/core-api", async (original) => ({
  ...(await original<typeof import("../lib/core-api")>()),
  getLines: vi.fn(),
  getLineTimetable: vi.fn(),
}));

const stop = (stopId: string, name: string, scheduledTime: string, dayOffset = 0) => ({ stopId, name, scheduledTime, dayOffset });
const timetable = (trips: TimetableData["trips"], extra: Partial<LineTimetable> = {}): LineTimetable => ({
  lineId: "line-2",
  directionId: "outbound",
  serviceDayType: "WEEKDAY",
  designation: "Coimbra-B – Serpins",
  source: null,
  trips,
  ...extra,
});

afterEach(() => {
  vi.useRealTimers();
  clearTimetableCache();
});

describe("service day at the local time of Portugal", () => {
  it("reads the date and minute in Lisbon, including across summer time", () => {
    expect(lisbonNow(new Date("2026-12-01T23:30:00Z"))).toEqual({ date: "2026-12-01", minutes: 23 * 60 + 30 });
    // Summer: Lisbon is UTC+1, so 23:30 UTC is already the next day.
    expect(lisbonNow(new Date("2026-07-01T23:30:00Z"))).toEqual({ date: "2026-07-02", minutes: 30 });
    expect(previousDate("2027-01-01")).toBe("2026-12-31");
  });

  it("uses the Sunday timetable on Sundays and national public holidays", () => {
    expect(serviceDayOf("2026-11-30")).toBe("WEEKDAY");
    expect(serviceDayOf("2026-12-01")).toBe("SUNDAY_OR_HOLIDAY"); // Restoration of Independence
    expect(serviceDayOf("2026-12-05")).toBe("SATURDAY");
    expect(serviceDayOf("2026-12-06")).toBe("SUNDAY_OR_HOLIDAY");
    // Easter 2027 is 28 March: Good Friday 26 March, Corpus Christi 27 May.
    expect(isPublicHoliday("2027-03-26")).toBe(true);
    expect(isPublicHoliday("2027-05-27")).toBe(true);
    expect(isPublicHoliday("2027-03-25")).toBe(false);
  });
});

describe("next departures from a stop", () => {
  const today = [
    timetable([
      { tripId: "a", stops: [stop("cb", "Coimbra-B", "08:00"), stop("vf", "Vale das Flores", "08:20")] },
      { tripId: "b", stops: [stop("cb", "Coimbra-B", "08:10"), stop("se", "Serpins", "09:20")] },
      { tripId: "c", stops: [stop("cb", "Coimbra-B", "23:55"), stop("se", "Serpins", "00:40", 1)] },
      // Ends at Coimbra-B: an arrival, not a departure.
      { tripId: "d", stops: [stop("vf", "Vale das Flores", "08:00"), stop("cb", "Coimbra-B", "08:15")] },
    ]),
  ];

  it("lists the trips leaving after now, soonest first, with each trip's own destination", () => {
    const departures = nextDepartures("cb", { date: "2026-11-30", minutes: 8 * 60 + 5 }, today, []);
    expect(departures.map((item) => [item.tripId, item.destination, item.time, item.inMinutes])).toEqual([
      ["b", "Serpins", "08:10", 5],
      ["c", "Serpins", "23:55", 950],
    ]);
  });

  it("counts yesterday's trips after midnight as this morning's departures", () => {
    const yesterday = [timetable([{ tripId: "late", stops: [stop("se", "Serpins", "23:40"), stop("cb", "Coimbra-B", "00:30", 1), stop("x", "Arnado", "00:33", 1)] }])];
    const departures = nextDepartures("cb", { date: "2026-12-01", minutes: 10 }, today, yesterday);
    expect(departures[0]).toMatchObject({ tripId: "late", time: "00:30", inMinutes: 20 });
  });
});

describe("journeys between two stops", () => {
  // line-2 Coimbra-B -> Arnado -> Aeminium -> Portagem; line-1 Loja -> Portagem -> Parque; line-3 Arnado -> Loja.
  const line2 = timetable([
    { tripId: "u1-a", stops: [stop("cb", "Coimbra-B", "08:00"), stop("ar", "Arnado", "08:04"), stop("ae", "Aeminium", "08:06"), stop("po", "Portagem", "08:08")] },
    { tripId: "u1-b", stops: [stop("cb", "Coimbra-B", "08:20"), stop("ar", "Arnado", "08:24"), stop("ae", "Aeminium", "08:26"), stop("po", "Portagem", "08:28")] },
  ]);
  const line1 = timetable(
    [
      { tripId: "s2-a", stops: [stop("lo", "Loja de Cidadão", "08:05"), stop("po", "Portagem", "08:09"), stop("pa", "Parque", "08:11")] },
      { tripId: "s2-b", stops: [stop("lo", "Loja de Cidadão", "08:12"), stop("po", "Portagem", "08:16"), stop("pa", "Parque", "08:18")] },
    ],
    { lineId: "line-1", designation: "República – Serpins" },
  );

  it("finds direct trips leaving at or after the time, in order", () => {
    const journeys = planJourneys([line2, line1], "cb", "po", 8 * 60 + 1);
    expect(journeys.map((item) => [item.departure, item.arrival, item.changes])).toEqual([["08:20", "08:28", 0]]);
    expect(journeys[0].legs[0].stops.map((item) => item.name)).toEqual(["Coimbra-B", "Arnado", "Aeminium", "Portagem"]);
  });

  it("changes bus once, leaving at least the change time, when no trip runs through", () => {
    expect(MIN_CHANGE).toBe(2);
    const journeys = planJourneys([line2, line1], "cb", "pa", 8 * 60);
    // 08:08 at Portagem: 08:09 is too tight, so the 08:16 bus; the 08:20 trip gets there too late.
    expect(journeys.map((item) => [item.departure, item.arrival, item.changes, item.legs[0].stops.at(-1)?.name])).toEqual([
      ["08:00", "08:18", 1, "Portagem"],
    ]);
  });

  it("returns nothing for the same stop", () => {
    expect(planJourneys([line2], "cb", "cb", 0)).toEqual([]);
  });
});

describe("GET /api/departures", () => {
  it("answers the next departures of today's service day at the stop", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T08:05:00Z")); // Monday, 08:05 in Lisbon
    vi.mocked(getLines).mockResolvedValue({
      kind: "success",
      data: [{ lineId: "line-2", designation: "Coimbra-B – Serpins", directions: [{ directionId: "outbound", originLabel: "Coimbra-B", destinationLabel: "Serpins" }] }],
    });
    vi.mocked(getLineTimetable).mockImplementation(async (lineId, directionId, serviceDayType) => ({
      kind: "success",
      data: {
        lineId,
        directionId,
        serviceDayType,
        source: null,
        trips: serviceDayType === "WEEKDAY" ? [{ tripId: "b", stops: [stop("cb", "Coimbra-B", "08:10"), stop("se", "Serpins", "09:20")] }] : [],
      },
    }));
    const { GET } = await import("../app/api/departures/route");

    const response = await GET(new Request("http://localhost/api/departures?stopId=cb"));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      stopId: "cb",
      serviceDay: "WEEKDAY",
      departures: [{ lineId: "line-2", destination: "Serpins", time: "08:10", inMinutes: 5 }],
    });
  });

  it("answers 400 without a stop and 503 when core is unavailable", async () => {
    vi.mocked(getLines).mockResolvedValue({ kind: "unavailable" });
    const { GET } = await import("../app/api/departures/route");

    expect((await GET(new Request("http://localhost/api/departures"))).status).toBe(400);
    expect((await GET(new Request("http://localhost/api/departures?stopId=cb"))).status).toBe(503);
  });
});

describe("GET /api/journeys", () => {
  it("answers 400 for a missing or invalid parameter", async () => {
    const { GET } = await import("../app/api/journeys/route");
    expect((await GET(new Request("http://localhost/api/journeys?from=a&to=b&day=WEEKDAY"))).status).toBe(400);
    expect((await GET(new Request("http://localhost/api/journeys?from=a&to=b&day=MONDAY&after=08:00"))).status).toBe(400);
  });

  it("plans with the timetables of the chosen service day", async () => {
    vi.mocked(getLines).mockResolvedValue({
      kind: "success",
      data: [{ lineId: "line-2", designation: "Coimbra-B – Serpins", directions: [{ directionId: "outbound", originLabel: "Coimbra-B", destinationLabel: "Serpins" }] }],
    });
    vi.mocked(getLineTimetable).mockImplementation(async (lineId, directionId, serviceDayType) => ({
      kind: "success",
      data: {
        lineId,
        directionId,
        serviceDayType,
        source: null,
        trips: serviceDayType === "SATURDAY" ? [{ tripId: "sat", stops: [stop("cb", "Coimbra-B", "09:00"), stop("se", "Serpins", "10:10")] }] : [],
      },
    }));
    const { GET } = await import("../app/api/journeys/route");

    const response = await GET(new Request("http://localhost/api/journeys?from=cb&to=se&day=SATURDAY&after=08:30"));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ journeys: [{ departure: "09:00", arrival: "10:10", minutes: 70, changes: 0 }] });
  });
});
