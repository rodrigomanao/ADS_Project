// Feature 007 T019: the trips the validator offers (FR-008, A-07).
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("../lib/service-day", async (original) => ({
  ...(await original<typeof import("../lib/service-day")>()),
  lisbonNow: () => ({ date: "2026-12-03", minutes: 10 * 60 }),
}));
const cachedTimetable = vi.fn();
vi.mock("../lib/timetable-cache", () => ({ cachedTimetable: (...args: unknown[]) => cachedTimetable(...args) }));

import { loadTrips } from "../app/account/validate/actions";

const trip = (tripId: string, times: [string, number][]) => ({
  tripId,
  stops: times.map(([scheduledTime, dayOffset], index) => ({ stopId: `s-${index}`, name: `Stop ${index}`, scheduledTime, dayOffset })),
});

describe("loadTrips", () => {
  it("offers today's trips not yet ended, in departure order, after-midnight ones last", async () => {
    cachedTimetable.mockResolvedValue({
      kind: "success",
      data: {
        lineId: "line-1",
        directionId: "outbound",
        serviceDayType: "WEEKDAY",
        trips: [
          trip("night", [["00:22", 1], ["00:39", 1]]),
          trip("ended", [["08:00", 0], ["08:30", 0]]),
          trip("noon", [["12:00", 0], ["12:30", 0]]),
          trip("running", [["09:50", 0], ["10:20", 0]]),
        ],
      },
    });

    const result = await loadTrips("line-1", "outbound");

    expect(cachedTimetable).toHaveBeenCalledWith("line-1", "outbound", "WEEKDAY");
    expect(result.kind === "trips" && result.trips.map((item) => [item.tripId, item.departure])).toEqual([
      ["running", "09:50"],
      ["noon", "12:00"],
      ["night", "00:22 (after midnight)"],
    ]);
  });

  it("says when the timetable is unavailable", async () => {
    cachedTimetable.mockResolvedValue({ kind: "unavailable" });
    await expect(loadTrips("line-1", "outbound")).resolves.toEqual({ kind: "unavailable" });
  });
});
