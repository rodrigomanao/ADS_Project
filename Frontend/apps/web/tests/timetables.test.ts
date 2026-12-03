// Feature 003 (RF-03, RF-04): next departures at a stop at the local time of Portugal, the service day that
// applies on a date, and journeys between two stops (direct or with one change).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TimetableData } from "../lib/core-api";
import { getLineTimetable, getLines } from "../lib/core-api";
import { nextDepartures, type LineTimetable } from "../lib/departures";
import { isPublicHoliday, lisbonNow, previousDate, serviceDayOf } from "../lib/service-day";
import { MIN_CHANGE, planJourneys } from "../lib/journeys";
import { clearTimetableCache } from "../lib/timetable-cache";
import { getOccupancyLevels } from "../lib/ticketing-api";
import { getDisruptionEffects } from "../lib/disruptions-api";
import type { Effects, TripEffect } from "../lib/disruption-effects";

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

// Feature 008: occupancy levels come from ticketing; by default it does not answer (FR-012).
vi.mock("../lib/ticketing-api", async (original) => ({
  ...(await original<typeof import("../lib/ticketing-api")>()),
  getOccupancyLevels: vi.fn(async () => null),
}));

// Feature 004: by default nothing is disrupted.
vi.mock("../lib/disruptions-api", () => ({ getDisruptionEffects: vi.fn() }));
const effectsOf = (serviceDate: string, ...trips: Partial<TripEffect>[]): Effects => ({
  serviceDate,
  disruptions: [{ disruptionId: "d", type: "DELAY", periodStart: "2026-11-30T00:00:00Z", periodEnd: "2026-12-01T00:00:00Z", notice: "Slow." }],
  trips: trips.map((trip) => ({ tripId: "", cancelled: false, delayMinutes: null, notServedStopIds: [], disruptionIds: ["d"], ...trip })),
  stops: [],
});
beforeEach(() => {
  vi.mocked(getDisruptionEffects).mockReset().mockImplementation(async (date) => effectsOf(date));
});

afterEach(() => {
  vi.useRealTimers();
  clearTimetableCache();
  vi.mocked(getOccupancyLevels).mockReset();
  vi.mocked(getOccupancyLevels).mockResolvedValue(null);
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

  // The same list as ServiceDayCalendarTest in core (004, plan P-03): the rule exists twice and must not diverge.
  it.each([
    ["2026-01-01", "SUNDAY_OR_HOLIDAY"],
    ["2026-04-03", "SUNDAY_OR_HOLIDAY"],
    ["2026-04-05", "SUNDAY_OR_HOLIDAY"],
    ["2026-04-25", "SUNDAY_OR_HOLIDAY"],
    ["2026-05-01", "SUNDAY_OR_HOLIDAY"],
    ["2026-06-04", "SUNDAY_OR_HOLIDAY"],
    ["2026-06-10", "SUNDAY_OR_HOLIDAY"],
    ["2026-08-15", "SUNDAY_OR_HOLIDAY"],
    ["2026-10-05", "SUNDAY_OR_HOLIDAY"],
    ["2026-11-01", "SUNDAY_OR_HOLIDAY"],
    ["2026-11-30", "WEEKDAY"],
    ["2026-12-01", "SUNDAY_OR_HOLIDAY"],
    ["2026-12-02", "WEEKDAY"],
    ["2026-12-04", "WEEKDAY"],
    ["2026-12-05", "SATURDAY"],
    ["2026-12-06", "SUNDAY_OR_HOLIDAY"],
    ["2026-12-08", "SUNDAY_OR_HOLIDAY"],
    ["2026-12-25", "SUNDAY_OR_HOLIDAY"],
    ["2027-01-01", "SUNDAY_OR_HOLIDAY"],
    ["2027-03-25", "WEEKDAY"],
    ["2027-03-26", "SUNDAY_OR_HOLIDAY"],
    ["2027-03-27", "SATURDAY"],
    ["2027-03-28", "SUNDAY_OR_HOLIDAY"],
    ["2027-04-25", "SUNDAY_OR_HOLIDAY"],
    ["2027-05-01", "SUNDAY_OR_HOLIDAY"],
    ["2027-05-27", "SUNDAY_OR_HOLIDAY"],
    ["2027-05-28", "WEEKDAY"],
    ["2027-06-10", "SUNDAY_OR_HOLIDAY"],
    ["2027-08-15", "SUNDAY_OR_HOLIDAY"],
    ["2027-10-05", "SUNDAY_OR_HOLIDAY"],
    ["2027-11-01", "SUNDAY_OR_HOLIDAY"],
    ["2027-12-01", "SUNDAY_OR_HOLIDAY"],
    ["2027-12-08", "SUNDAY_OR_HOLIDAY"],
    ["2027-12-25", "SUNDAY_OR_HOLIDAY"],
  ])("agrees with core on %s", (date, expected) => {
    expect(serviceDayOf(date)).toBe(expected);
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
    expect(departures[0]).toMatchObject({ tripId: "late", time: "00:30", inMinutes: 20, serviceDate: "2026-11-30" });
    expect(departures[1]).toMatchObject({ serviceDate: "2026-12-01" });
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

  // Trial changes (2026-12-03, @hramos08): the staff browser sends its recalculated timetables; only its answer uses them.
  it("POST answers with the trial timetables the browser sends in place of core's", async () => {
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
    const trial = {
      lineId: "line-2",
      directionId: "outbound",
      serviceDayType: "WEEKDAY",
      trips: [{ tripId: "b", stops: [stop("trial-new-1", "Trial", "08:07"), stop("cb", "Coimbra-B", "08:12"), stop("se", "Serpins", "09:22")] }],
    };
    const { GET, POST } = await import("../app/api/departures/route");
    const post = (body: unknown) => POST(new Request("http://localhost/api/departures", { method: "POST", body: JSON.stringify(body) }));

    expect(await (await post({ stopId: "trial-new-1", timetables: [trial] })).json()).toMatchObject({
      departures: [{ lineId: "line-2", time: "08:07", inMinutes: 2 }],
    });
    expect(await (await post({ stopId: "cb", timetables: [trial] })).json()).toMatchObject({ departures: [{ time: "08:12" }] });
    expect(await (await GET(new Request("http://localhost/api/departures?stopId=cb"))).json()).toMatchObject({ departures: [{ time: "08:10" }] });
    expect((await post({ stopId: "cb", timetables: "nope" })).status).toBe(400);
    expect((await post({ timetables: [] })).status).toBe(400);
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

  // 2026-12-03, @hramos08: the timetables page did not show the stops and times of the staff member's trial changes.
  it("POST plans with the trial timetables the browser sends in place of core's, for that answer only", async () => {
    vi.mocked(getLines).mockResolvedValue({
      kind: "success",
      data: [{ lineId: "line-2", designation: "Coimbra-B – Serpins", directions: [{ directionId: "outbound", originLabel: "Coimbra-B", destinationLabel: "Serpins" }] }],
    });
    vi.mocked(getLineTimetable).mockImplementation(async (lineId, directionId, serviceDayType) => ({
      kind: "success",
      data: { lineId, directionId, serviceDayType, source: null, trips: [{ tripId: "sat", stops: [stop("cb", "Coimbra-B", "09:00"), stop("se", "Serpins", "10:10")] }] },
    }));
    const trial = {
      lineId: "line-2",
      directionId: "outbound",
      serviceDayType: "SATURDAY",
      trips: [{ tripId: "sat", stops: [stop("cb", "Coimbra-B", "09:00"), stop("trial-new-1", "Helder2", "09:30"), stop("se", "Serpins", "10:15")] }],
    };
    const { GET, POST } = await import("../app/api/journeys/route");
    const post = (body: unknown) => POST(new Request("http://localhost/api/journeys", { method: "POST", body: JSON.stringify(body) }));
    const ask = { from: "cb", to: "trial-new-1", day: "SATURDAY", after: "08:30" };

    expect(await (await post({ ...ask, timetables: [trial] })).json()).toMatchObject({
      from: "cb",
      to: "trial-new-1",
      journeys: [{ departure: "09:00", arrival: "09:30", changes: 0 }],
    });
    expect(await (await post({ ...ask, to: "se", timetables: [trial] })).json()).toMatchObject({ journeys: [{ arrival: "10:15" }] });
    expect(await (await GET(new Request("http://localhost/api/journeys?from=cb&to=se&day=SATURDAY&after=08:30"))).json()).toMatchObject({
      journeys: [{ arrival: "10:10" }],
    });
    expect((await post({ ...ask, timetables: "nope" })).status).toBe(400);
    expect((await post({ ...ask, after: "8h", timetables: [] })).status).toBe(400);
  });
});

describe("occupancy levels for passengers (feature 008)", () => {
  const oneLine = () => {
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
        trips:
          serviceDayType === "WEEKDAY"
            ? [
                { tripId: "b", stops: [stop("cb", "Coimbra-B", "08:10"), stop("se", "Serpins", "09:20")] },
                { tripId: "e", stops: [stop("cb", "Coimbra-B", "08:40"), stop("se", "Serpins", "09:50")] },
              ]
            : [],
      },
    }));
  };

  it("adds each departure's level when ticketing answers, never a number", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T08:05:00Z"));
    oneLine();
    vi.mocked(getOccupancyLevels).mockResolvedValue(new Map([["b", "HIGH"]]));
    const { GET } = await import("../app/api/departures/route");

    const response = await GET(new Request("http://localhost/api/departures?stopId=cb"));
    const text = await response.text();

    expect(vi.mocked(getOccupancyLevels)).toHaveBeenCalledWith("2026-11-30", ["b", "e"]);
    expect(JSON.parse(text).departures).toMatchObject([{ tripId: "b", level: "HIGH" }, { tripId: "e" }]);
    expect(JSON.parse(text).departures[1].level).toBeUndefined();
    expect(text).not.toContain("boardings");
    expect(text).not.toContain("capacity");
  });

  it("answers the departures without levels when ticketing fails", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T08:05:00Z"));
    oneLine();
    const { GET } = await import("../app/api/departures/route");

    const response = await GET(new Request("http://localhost/api/departures?stopId=cb"));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.departures).toHaveLength(2);
    expect(body.departures.every((departure: { level?: string }) => departure.level === undefined)).toBe(true);
  });

  it("adds levels to the journeys of today's service day only", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T07:00:00Z")); // Monday
    oneLine();
    vi.mocked(getOccupancyLevels).mockResolvedValue(new Map([["b", "MEDIUM"]]));
    const { GET } = await import("../app/api/journeys/route");

    const today = await (await GET(new Request("http://localhost/api/journeys?from=cb&to=se&day=WEEKDAY&after=08:00"))).json();
    expect(today.journeys[0].legs[0]).toMatchObject({ tripId: "b", level: "MEDIUM" });
    expect(today.journeys[1].legs[0].level).toBeUndefined();
    expect(vi.mocked(getOccupancyLevels)).toHaveBeenCalledWith("2026-11-30", ["b", "e"]);

    vi.mocked(getOccupancyLevels).mockClear();
    await GET(new Request("http://localhost/api/journeys?from=cb&to=se&day=SATURDAY&after=08:00"));
    expect(vi.mocked(getOccupancyLevels)).not.toHaveBeenCalled();
  });
});

describe("disruptions in the next departures (feature 004, T026)", () => {
  const trip = (tripId: string, time: string, dayOffset = 0) => ({
    tripId,
    stops: [stop("cb", "Coimbra-B", time, dayOffset), stop("se", "Serpins", "09:59", dayOffset)],
  });
  const board = [timetable([trip("a", "08:00"), trip("b", "08:10"), trip("c", "08:20"), trip("d", "08:30"), trip("e", "08:40")])];
  const at = (time: string) => ({ date: "2026-11-30", minutes: Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) });
  const listed = (now: string, ...trips: Partial<TripEffect>[]) =>
    nextDepartures("cb", at(now), board, [], 3, { today: effectsOf("2026-11-30", ...trips), yesterday: null });

  it("keeps a delayed departure until its expected time, in that order", () => {
    const late = { tripId: "a", delayMinutes: 25 };
    expect(listed("08:05", late).map((item) => [item.tripId, item.time, item.inMinutes])).toEqual([
      ["b", "08:10", 5],
      ["c", "08:20", 15],
      ["a", "08:00", 20],
    ]);
    expect(listed("08:25", late)[0]).toMatchObject({ tripId: "a", inMinutes: 0, marks: { delayMinutes: 25, notices: ["Slow."] } });
    expect(listed("08:26", late).map((item) => item.tripId)).toEqual(["d", "e"]);
  });

  it("keeps a cancelled or not served one until its scheduled time only", () => {
    for (const off of [{ tripId: "a", cancelled: true }, { tripId: "a", delayMinutes: 30, notServedStopIds: ["cb"] }]) {
      expect(listed("08:00", off)[0]).toMatchObject({ tripId: "a", inMinutes: 0 });
      expect(listed("08:01", off)[0].tripId).toBe("b");
    }
  });

  it("is not changed by another stop of the trip that is not served", () => {
    expect(listed("08:00", { tripId: "a", delayMinutes: 5, notServedStopIds: ["se"] })[0]).toMatchObject({ tripId: "a", inMinutes: 5 });
  });

  it("lists three not cancelled and the cancelled ones among them, not after", () => {
    expect(listed("07:55", { tripId: "a", cancelled: true }, { tripId: "c", cancelled: true }).map((item) => item.tripId)).toEqual(["a", "b", "c", "d", "e"]);
    expect(listed("07:55", { tripId: "d", cancelled: true }).map((item) => item.tripId)).toEqual(["a", "b", "c"]);
    expect(listed("08:15", ...["c", "d", "e"].map((tripId) => ({ tripId, cancelled: true }))).map((item) => item.tripId)).toEqual(["c", "d", "e"]);
  });

  it("marks yesterday's trips with yesterday's effects only, past midnight", () => {
    const night = [timetable([{ tripId: "n", stops: [stop("cb", "Coimbra-B", "23:58"), stop("se", "Serpins", "00:40", 1)] }])];
    const now = { date: "2026-12-01", minutes: 5 };
    const late = effectsOf("2026-11-30", { tripId: "n", delayMinutes: 10 });
    expect(nextDepartures("cb", now, [], night, 3, { today: null, yesterday: late })).toMatchObject([
      { tripId: "n", time: "23:58", inMinutes: 3, serviceDate: "2026-11-30" },
    ]);
    expect(nextDepartures("cb", now, [], night, 3, { today: late, yesterday: null })).toEqual([]);
  });

  const oneLine = () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T08:05:00Z"));
    vi.mocked(getLines).mockResolvedValue({
      kind: "success",
      data: [{ lineId: "line-2", designation: "L", directions: [{ directionId: "outbound", originLabel: "A", destinationLabel: "B" }] }],
    });
    vi.mocked(getLineTimetable).mockReset().mockImplementation(async (lineId, directionId, serviceDayType) => ({
      kind: "success",
      data: { lineId, directionId, serviceDayType, source: null, trips: serviceDayType === "WEEKDAY" ? board[0].trips : [] },
    }));
  };
  const ask = async () => {
    const { GET } = await import("../app/api/departures/route");
    return (await GET(new Request("http://localhost/api/departures?stopId=cb"))).json();
  };

  it("asks for both days each time while the timetable comes from the cache", async () => {
    oneLine();
    expect((await ask()).departures[0]).not.toHaveProperty("marks");
    const asked = vi.mocked(getLineTimetable).mock.calls.length;
    vi.mocked(getDisruptionEffects).mockImplementation(async (date) =>
      date === "2026-11-30" ? effectsOf(date, { tripId: "b", delayMinutes: 7 }) : effectsOf(date));

    const answer = await ask();

    expect(answer.departures[0]).toMatchObject({ tripId: "b", time: "08:10", inMinutes: 12, marks: { delayMinutes: 7 } });
    expect(answer.changesUnknown).toBe(false);
    expect(vi.mocked(getLineTimetable).mock.calls.length).toBe(asked);
    expect(vi.mocked(getDisruptionEffects).mock.calls.map(([date]) => date)).toEqual(["2026-11-30", "2026-11-29", "2026-11-30", "2026-11-29"]);
  });

  it("asks for the effects in parallel with the timetables", async () => {
    oneLine();
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const answered = vi.mocked(getLineTimetable).getMockImplementation()!;
    vi.mocked(getLineTimetable).mockImplementation(async (...args) => {
      await gate;
      return answered(...args);
    });
    const pending = ask();
    await vi.waitFor(() => expect(vi.mocked(getDisruptionEffects)).toHaveBeenCalledTimes(2));
    release();
    expect((await pending).departures).toHaveLength(3);
  });

  it.each(["2026-11-30", "2026-11-29"])("answers the schedule and says so when the effects of %s are unknown", async (unknown) => {
    oneLine();
    vi.mocked(getDisruptionEffects).mockImplementation(async (date) => (date === unknown ? null : effectsOf(date)));
    const answer = await ask();
    expect(answer.changesUnknown).toBe(true);
    expect(answer.departures).toHaveLength(3);
  });
});

describe("disruptions in the journeys (feature 004, T027)", () => {
  const plan = () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T07:00:00Z"));
    vi.mocked(getLines).mockResolvedValue({
      kind: "success",
      data: [{ lineId: "line-2", designation: "L", directions: [{ directionId: "outbound", originLabel: "A", destinationLabel: "B" }] }],
    });
    vi.mocked(getLineTimetable).mockImplementation(async (lineId, directionId, serviceDayType) => ({
      kind: "success",
      data: {
        lineId, directionId, serviceDayType, source: null,
        trips: ["08:10", "08:40", "09:10"].map((time) => ({ tripId: `t-${time}`, stops: [stop("cb", "Coimbra-B", time), stop("se", "Serpins", "09:59")] })),
      },
    }));
  };
  const ask = async (day = "WEEKDAY") => {
    const { GET } = await import("../app/api/journeys/route");
    return (await GET(new Request(`http://localhost/api/journeys?from=cb&to=se&day=${day}&after=08:00`))).json();
  };
  type Planned = { departure: string; legs: { tripId: string; marks?: unknown }[] };
  const without = (journeys: Planned[]) => journeys.map((item) => ({ ...item, legs: item.legs.map((leg) => ({ ...leg, marks: undefined })) }));

  it("proposes the same journeys, with the affected legs marked", async () => {
    plan();
    const before = await ask();
    vi.mocked(getDisruptionEffects).mockImplementation(async (date) =>
      effectsOf(date, { tripId: "t-09:10", cancelled: true }, { tripId: "t-08:40", delayMinutes: 90, notServedStopIds: ["se"] }));
    const after = await ask();

    expect(without(after.journeys)).toEqual(without(before.journeys));
    expect(before.journeys[0].legs[0]).not.toHaveProperty("marks");
    const marked = after.journeys.flatMap((item: Planned) => item.legs).filter((leg: { marks?: unknown }) => leg.marks);
    expect(marked).toEqual([expect.objectContaining({ tripId: "t-09:10", marks: expect.objectContaining({ cancelled: true, notices: ["Slow."] }) })]);
    expect(after.changesUnknown).toBe(false);
  });

  it("asks for today's category only", async () => {
    plan();
    const answer = await ask("SATURDAY");
    expect(vi.mocked(getDisruptionEffects)).not.toHaveBeenCalled();
    expect(answer.changesUnknown).toBe(false);
    await ask();
    expect(vi.mocked(getDisruptionEffects)).toHaveBeenCalledExactlyOnceWith("2026-11-30");
  });

  it("answers the schedule and says so when the effects are unknown", async () => {
    plan();
    vi.mocked(getDisruptionEffects).mockResolvedValue(null);
    const answer = await ask();
    expect(answer.changesUnknown).toBe(true);
    expect(answer.journeys.length).toBeGreaterThan(0);
  });
});
