// Times of a stop added in trial mode (2026-12-03, @hramos08): staff give the minutes from the stop before and to
// the stop after; the new stop's time and every later time of each trip follow. At the first position the trip
// leaves the new stop earlier (only the minutes to the next stop); at the last, only the minutes from the stop before.
import { describe, expect, it } from "vitest";
import type { TimetableData } from "../lib/core-api";
import { dropStops, insertStop } from "../lib/trial-timetables";

const st = (stopId: string, scheduledTime: string, dayOffset = 0) => ({ stopId, name: stopId.toUpperCase(), scheduledTime, dayOffset });

const TIMETABLE: TimetableData = {
  lineId: "line-1",
  directionId: "outbound",
  serviceDayType: "WEEKDAY",
  trips: [
    { tripId: "t1", stops: [st("a", "07:00"), st("b", "07:10"), st("c", "07:20")] },
    { tripId: "t2", stops: [st("b", "08:10"), st("c", "08:20")] },
    { tripId: "t3", stops: [st("a", "23:50"), st("b", "23:58"), st("c", "00:05", 1)] },
  ],
};
const N = { stopId: "trial-new-1", name: "New" };
const times = (timetable: TimetableData, tripId: string) =>
  timetable.trips.find((trip) => trip.tripId === tripId)!.stops.map((stop) => `${stop.stopId} ${stop.scheduledTime}${stop.dayOffset ? "+1" : ""}`);

describe("a stop added between two stops", () => {
  it("is reached the given minutes after the stop before, and the later stops move by the difference", () => {
    const { timetable, changedTrips, beforeMidnight } = insertStop(TIMETABLE, "a", "b", N, { toNew: 3, toNext: 4 });
    // a→b took 10 min; now 3 + 4 = 7, so b and c come 3 min earlier.
    expect(times(timetable, "t1")).toEqual(["a 07:00", "trial-new-1 07:03", "b 07:07", "c 07:17"]);
    expect(times(timetable, "t3")).toEqual(["a 23:50", "trial-new-1 23:53", "b 23:57", "c 00:04+1"]);
    expect(changedTrips).toBe(2);
    expect(beforeMidnight).toEqual([]);
  });

  it("delays the later stops when the new times take longer", () => {
    const { timetable } = insertStop(TIMETABLE, "a", "b", N, { toNew: 6, toNext: 8 });
    expect(times(timetable, "t1")).toEqual(["a 07:00", "trial-new-1 07:06", "b 07:14", "c 07:24"]);
  });

  it("leaves a trip that does not run from the stop before to the stop after as it is", () => {
    const { timetable } = insertStop(TIMETABLE, "a", "b", N, { toNew: 3, toNext: 4 });
    expect(times(timetable, "t2")).toEqual(["b 08:10", "c 08:20"]);
  });
});

describe("a stop added at the first position", () => {
  it("makes the trips that start at the old first stop leave the new stop earlier; their other times stay", () => {
    const { timetable, changedTrips } = insertStop(TIMETABLE, null, "a", N, { toNext: 5 });
    expect(times(timetable, "t1")).toEqual(["trial-new-1 06:55", "a 07:00", "b 07:10", "c 07:20"]);
    expect(times(timetable, "t2")).toEqual(["b 08:10", "c 08:20"]);
    expect(changedTrips).toBe(2);
  });

  it("names the trips that would have to leave before the start of their service day", () => {
    const early: TimetableData = { ...TIMETABLE, trips: [{ tripId: "t0", stops: [st("a", "00:02"), st("b", "00:10")] }] };
    expect(insertStop(early, null, "a", N, { toNext: 5 }).beforeMidnight).toEqual(["t0"]);
  });
});

describe("a stop added at the last position", () => {
  it("is reached the given minutes after the old last stop of the trips that end there", () => {
    const { timetable } = insertStop(TIMETABLE, "c", null, N, { toNew: 5 });
    expect(times(timetable, "t1")).toEqual(["a 07:00", "b 07:10", "c 07:20", "trial-new-1 07:25"]);
    expect(times(timetable, "t2")).toEqual(["b 08:10", "c 08:20", "trial-new-1 08:25"]);
    expect(times(timetable, "t3")).toEqual(["a 23:50", "b 23:58", "c 00:05+1", "trial-new-1 00:10+1"]);
  });
});

describe("removed stops", () => {
  it("lose their times; a trip left without stops is dropped", () => {
    const only: TimetableData = { ...TIMETABLE, trips: [...TIMETABLE.trips, { tripId: "t4", stops: [st("b", "09:00")] }] };
    const timetable = dropStops(only, new Set(["a", "c"]));
    expect(times(timetable, "t1")).toEqual(["a 07:00", "c 07:20"]);
    expect(times(timetable, "t2")).toEqual(["c 08:20"]);
    expect(timetable.trips.some((trip) => trip.tripId === "t4")).toBe(false);
  });
});
