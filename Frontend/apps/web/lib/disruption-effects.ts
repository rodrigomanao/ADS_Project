// What disruptions change on one service day, as `core` answers it (feature 004, contracts/disruptions-api.yaml).
// `core` applies the rules (P-02); here the answer is only joined with the trips and stops of a page. No server
// code, so that client components can use it.

export type KnownDisruption = { disruptionId: string; type: string; periodStart: string; periodEnd: string; notice: string | null };
export type TripEffect = {
  tripId: string;
  cancelled: boolean;
  delayMinutes: number | null;
  notServedStopIds: string[];
  disruptionIds: string[];
};
export type StopEffect = { stopId: string; lineId: string | null; until: string; disruptionIds: string[] };
export type Effects = { serviceDate: string; disruptions: KnownDisruption[]; trips: TripEffect[]; stops: StopEffect[] };

/** What a page shows of one trip. */
export type TripMarks = { cancelled: boolean; delayMinutes: number | null; notServedStopIds: string[]; notices: string[] };

/** What a page shows of one stop of a line, now. */
export type StopMark = { until: string; notices: string[] };

function noticesOf(effects: Effects, ids: string[]): string[] {
  return effects.disruptions.flatMap(({ disruptionId, notice }) => (notice && ids.includes(disruptionId) ? [notice] : []));
}

export function tripMarks(effects: Effects | null | undefined, tripId: string): TripMarks | undefined {
  const effect = effects?.trips.find((trip) => trip.tripId === tripId);
  if (!effects || !effect) return undefined;
  const { cancelled, delayMinutes, notServedStopIds, disruptionIds } = effect;
  return { cancelled, delayMinutes, notServedStopIds, notices: noticesOf(effects, disruptionIds) };
}

export function stopMark(effects: Effects | null | undefined, lineId: string, stopId: string): StopMark | undefined {
  const found = effects?.stops.filter((stop) => stop.stopId === stopId && (stop.lineId === null || stop.lineId === lineId)) ?? [];
  if (!effects || found.length === 0) return undefined;
  const until = found.map((stop) => stop.until).reduce((last, end) => (Date.parse(end) > Date.parse(last) ? end : last));
  return { until, notices: noticesOf(effects, found.flatMap((stop) => stop.disruptionIds)) };
}

/** The delay of a call: none when the trip is cancelled or the stop is not served (C-04, A-14). */
export function delayAt(marks: TripMarks | undefined, stopId: string): number | null {
  if (!marks || marks.cancelled || marks.notServedStopIds.includes(stopId)) return null;
  return marks.delayMinutes;
}

/** Scheduled time (HH:mm) plus minutes, with the days after the service day. */
export function expectedTime(time: string, dayOffset: number, minutes: number): { time: string; dayOffset: number } {
  const total = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) + minutes;
  const inDay = total % 1440;
  return {
    time: `${String(Math.floor(inDay / 60)).padStart(2, "0")}:${String(inDay % 60).padStart(2, "0")}`,
    dayOffset: dayOffset + Math.floor(total / 1440),
  };
}
