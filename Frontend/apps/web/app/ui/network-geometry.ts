/**
 * Geometry of the network drawing (feature 001, RF-01/RF-02 presentation).
 *
 * The three line shapes are a schematic drawn by the team: lines run side by side on shared corridors with
 * 45-degree bends. The shapes are invented; which lines exist, their names and their ordered stops come
 * from `core` (`GET /api/v1/lines`, `GET /api/v1/lines/{id}/stops`). `layoutNetwork` places the stops of
 * the first three lines along these shapes, in the order `core` returns them; it never reorders them.
 */
export type Point = [number, number];

export const VIEW = { w: 1440, h: 900 };

// Centre lines of the shared corridors. Ends lie outside the view.
const WEST: Point = [-60, 140];
export const HUB: Point = [320, 520];
const NORTH: Point = [900, -60];
const SOUTH_A: Point = [440, 640];
const SOUTH_B: Point = [960, 640];
const VALLEY: Point = [1150, 830];
const EAST: Point = [1520, 460];

const GAP = 8; // half the distance between two lines that share a corridor
// Lines that place one stop within this distance share one marker; farther apart (a stop staff moved to a
// different place on one line), each place gets its own marker instead of one floating between them.
const MERGE = 6 * GAP;
const STOP_SPACING = 120; // decorative stops, when no network data is shown
const EDGE = 70; // keep data stops this far inside the view
const TERMINAL = 26; // the line runs this far past its first and last stop on the map
const SLOT = 44; // room per stop for a group of stops that no corridor of the drawing matches
// The first and last stops sit this much further in than the drawing's edge, so the stops of two lines
// that end together face each other across the corridor instead of both touching the edge.
const END_INSET = 2 * GAP;
// Lines that start at the west end start this much later: that end of the map is beside the stop card.
const WEST_LEAD = 110;

const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1]];
const scale = (a: Point, k: number): Point => [a[0] * k, a[1] * k];
const unit = (a: Point): Point => scale(a, 1 / Math.hypot(a[0], a[1]));
export const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const normal = (from: Point, to: Point): Point => {
  const [dx, dy] = unit(sub(to, from));
  return [-dy, dx];
};
const round = ([x, y]: Point): Point => [Math.round(x * 10) / 10, Math.round(y * 10) / 10];

/** The polyline moved sideways by `d`, with mitred corners so parallel lines stay parallel. */
function offset(points: Point[], d: number): Point[] {
  return points.map((point, i) => {
    const before = i > 0 ? normal(points[i - 1], point) : null;
    const after = i < points.length - 1 ? normal(point, points[i + 1]) : null;
    if (!before) return add(point, scale(after as Point, d));
    if (!after) return add(point, scale(before, d));
    const mitre = unit(add(before, after));
    const cos = mitre[0] * before[0] + mitre[1] * before[1];
    return add(point, scale(mitre, d / cos));
  });
}

export type Shape = { id: string; colour: string; base: Point[]; points: Point[]; d: string };

function shape(id: string, colour: string, base: Point[], side: number): Shape {
  const points = offset(base, side * GAP);
  return { id, colour, base, points, d: `M${points.map((p) => round(p).join(" ")).join(" L")}` };
}

/**
 * The line shapes, in the order data lines are given to them (line 1 red, line 2 blue, line 3 green). Each
 * runs in the direction its line's stops are listed: red from the north end to the east end, blue from the
 * west end to the east end, green from the west end to the north end.
 */
export const SHAPES: Shape[] = [
  shape("red", "var(--line-red)", [NORTH, HUB, SOUTH_A, SOUTH_B, VALLEY, EAST], -1),
  shape("blue", "var(--line-blue)", [WEST, HUB, SOUTH_A, SOUTH_B, VALLEY, EAST], 1),
  shape("green", "var(--line-green)", [WEST, HUB, NORTH], -1),
];

const inView = ([x, y]: Point, margin = 10) => x >= margin && x <= VIEW.w - margin && y >= margin && y <= VIEW.h - margin;

/** Decorative stops in route order (pages without network data): evenly spaced, bends included. */
export function decorativeStops(target: Shape): { point: Point; hub: boolean }[] {
  const hubIndex = target.base.indexOf(HUB);
  const stops: { point: Point; hub: boolean }[] = [];
  target.points.forEach((point, i) => {
    if (i > 0) {
      const from = target.points[i - 1];
      const count = Math.max(1, Math.round(distance(point, from) / STOP_SPACING));
      for (let k = 1; k < count; k += 1) stops.push({ point: add(from, scale(sub(point, from), k / count)), hub: false });
    }
    stops.push({ point, hub: i === hubIndex });
  });
  return stops.filter((stop) => inView(stop.point)).map((stop) => ({ ...stop, point: round(stop.point) }));
}

/* ---------- Placing data stops on the shapes ---------- */

type Sample = { s: number; point: Point };

function samplesOf(points: Point[], step = 4): Sample[] {
  const samples: Sample[] = [];
  let travelled = 0;
  for (let i = 1; i < points.length; i += 1) {
    const from = points[i - 1];
    const length = distance(points[i], from);
    for (let t = 0; t < length; t += step) {
      samples.push({ s: travelled + t, point: add(from, scale(sub(points[i], from), t / length)) });
    }
    travelled += length;
  }
  samples.push({ s: travelled, point: points[points.length - 1] });
  return samples;
}

export function pointAt(points: Point[], s: number): Point {
  let travelled = 0;
  for (let i = 1; i < points.length; i += 1) {
    const length = distance(points[i], points[i - 1]);
    if (s <= travelled + length) return add(points[i - 1], scale(sub(points[i], points[i - 1]), (s - travelled) / length));
    travelled += length;
  }
  return points[points.length - 1];
}

/** Distance along the polyline to each of its corners. */
function cornersOf(points: Point[]): number[] {
  const corners = [0];
  for (let i = 1; i < points.length; i += 1) corners.push(corners[i - 1] + distance(points[i], points[i - 1]));
  return corners;
}

/**
 * The way between two positions along a shape, corners included, so a bus follows the line's bends
 * instead of cutting across them.
 */
export function wayAlong(points: Point[], from: number, to: number): Point[] {
  const corners = cornersOf(points);
  const [low, high] = from <= to ? [from, to] : [to, from];
  const inside = corners.filter((c) => c > low + 0.5 && c < high - 0.5);
  const way = [pointAt(points, low), ...inside.map((c) => pointAt(points, c)), pointAt(points, high)];
  return from <= to ? way : way.reverse();
}

/**
 * Moves the last stop before the bottom of a V of the shape (a corner lower than both neighbours) onto the
 * tip, spreading the stops before and after it evenly again, so one stop sits on the tip instead of two
 * stops squeezing round it. The first and last positions do not move.
 */
function snapToValley(target: Shape, positions: number[]): number[] {
  if (positions.length < 3) return positions;
  const corners = cornersOf(target.points);
  const valleys = target.base
    .map((point, i) => ({ point, s: corners[i] }))
    .filter(({ point }, i) => i > 0 && i < target.base.length - 1 && point[1] > target.base[i - 1][1] && point[1] > target.base[i + 1][1]);
  const first = positions[0];
  const step = positions[1] - first;
  const valley = valleys.find(({ s }) => s > first && s < positions[positions.length - 1]);
  if (!valley || step <= 0) return positions;
  const last = positions[positions.length - 1];
  const k = Math.min(positions.length - 2, Math.max(1, Math.floor((valley.s - first) / step)));
  return positions.map((_, i) =>
    i <= k ? first + (i * (valley.s - first)) / k : valley.s + ((i - k) * (last - valley.s)) / (positions.length - 1 - k),
  );
}

/** The angle of the shape at a position: "flat", "down" (towards the lower right) or "up" (towards the upper right). */
function slopeAt(points: Point[], s: number): "flat" | "down" | "up" {
  const a = pointAt(points, Math.max(0, s - 6));
  const b = pointAt(points, s + 6);
  const [dx, dy] = sub(b, a);
  if (Math.abs(dy) < Math.abs(dx) * 0.3) return "flat";
  return dx * dy > 0 ? "down" : "up";
}

export type DataStop = { stopId: string; name: string };
export type DataDirection = {
  directionId: string;
  originLabel: string;
  destinationLabel: string;
  stops: DataStop[];
};
export type DataLine = { lineId: string; designation: string; stops: DataStop[]; directions?: DataDirection[] };

export type PlacedLine = {
  lineId: string;
  designation: string;
  colour: string;
  shapeId: string;
  stops: (DataStop & { point: Point; s: number })[];
  /** Distance along the shape from just before the first stop to just after the last (the drawn line on the map). */
  span: [number, number];
};
export type PlacedStop = {
  /** Unique per marker: the stop id, plus a suffix when lines place the same stop in different spots. */
  key: string;
  stopId: string;
  name: string;
  point: Point;
  /** Where the name goes: above the line (leaning), below it, or to its left or right. */
  label: "up" | "down" | "left" | "right";
  /** True where lines that share the stop part ways (the junction of the drawing). */
  interchange: boolean;
  lines: { lineId: string; designation: string; colour: string; position: number; count: number }[];
};
export type NetworkLayout = { lines: PlacedLine[]; stops: PlacedStop[] };

/**
 * Places the ordered stops of up to three lines on the shapes, keeping `core`'s order on every line.
 *
 * 1. The line with the most stops goes first. Its stops are grouped by the other lines that also serve
 *    them, and each group is spread over the part of the shape that runs beside those lines; so the stop
 *    where lines part ways lands on the junction of the drawing. A group that no part matches (stops
 *    served by this line alone between two shared stretches, such as Aeminium between Arnado and
 *    Portagem) gets room at the border of the neighbouring parts.
 * 2. Every other line puts the stops it shares with lines already placed at the nearest point of its own
 *    shape (so a shared stop sits in one place), and spreads its other stops evenly between those.
 * If the groups of step 1 do not match the drawing, that line's stops are simply spread evenly.
 */
export function layoutNetwork(data: DataLine[]): NetworkLayout {
  const entries = data.slice(0, SHAPES.length).map((line, index) => {
    const target = SHAPES[index];
    const samples = samplesOf(target.points).filter((sample) => inView(sample.point, EDGE));
    const inner = samples.filter((sample) => inView(sample.point, EDGE + END_INSET));
    const lead = target.base[0] === WEST ? WEST_LEAD : 0;
    const start = inner.length ? inner[0].s + lead : 0;
    const end = inner.length ? inner[inner.length - 1].s : 0;
    return { line, index, target, samples, start, end, positions: [] as number[] };
  });
  const servedBy = new Map<string, Set<number>>();
  entries.forEach(({ line, index }) => line.stops.forEach((stop) => servedBy.set(stop.stopId, (servedBy.get(stop.stopId) ?? new Set()).add(index))));

  const even = (count: number, from: number, to: number) =>
    Array.from({ length: count }, (_, i) => (count === 1 ? (from + to) / 2 : from + (i * (to - from)) / (count - 1)));

  // Step 1: by groups of stops shared with the same lines, the line with the most stops whose groups fit the
  // drawing. Staff can add stops (feature 003, trial mode), so a line can catch up with the longest one; a line
  // whose groups do not fit would be spread evenly and pull the other lines' shared stops away from theirs
  // (2026-12-03). If no line fits, the longest is spread evenly.
  const sorted = [...entries].sort((a, b) => b.line.stops.length - a.line.stops.length || a.index - b.index);
  const fit = (first: (typeof entries)[number]): number[] | null => {
    const others = entries.filter((entry) => entry !== first);
    const key = (set: Iterable<number>) => [...set].sort().join(",");
    // Parts of the shape and the other lines running beside each part.
    const parts: { key: string; from: number; to: number }[] = [];
    for (const sample of first.samples) {
      const beside = others.filter((other) => other.samples.some((o) => distance(o.point, sample.point) <= GAP * 2 + 6)).map((other) => other.index);
      const k = key(beside);
      const last = parts[parts.length - 1];
      if (last && last.key === k) last.to = sample.s;
      else parts.push({ key: k, from: sample.s, to: sample.s });
    }
    const merged = parts.filter((part) => part.to - part.from > 30);
    // Groups of consecutive stops served by the same other lines.
    const runs: { key: string; count: number }[] = [];
    first.line.stops.forEach((stop) => {
      const k = key([...(servedBy.get(stop.stopId) ?? [])].filter((index) => index !== first.index));
      const last = runs[runs.length - 1];
      if (last && last.key === k) last.count += 1;
      else runs.push({ key: k, count: 1 });
    });
    // Stops of this line only, inside a stretch it shares with the same lines on both sides or at one of its ends
    // (stops staff add in trial mode, 2026-12-03), belong to that stretch: they take a place among its stops instead
    // of needing a part of the drawing of their own.
    const groups: { key: string; count: number }[] = [];
    runs.forEach((run, r) => {
      const last = groups[groups.length - 1];
      const before = runs[r - 1];
      const after = runs[r + 1];
      if (run.key === "" && before && after && before.key === after.key) last.count += run.count;
      else if (run.key === "" && !before && after) after.count += run.count;
      else if (run.key === "" && before && !after) last.count += run.count;
      else if (last && last.key === run.key) last.count += run.count;
      else groups.push({ ...run });
    });
    let cursor = 0;
    const matched: ({ from: number; to: number } | null)[] = groups.map((group) => {
      let look = cursor;
      while (look < merged.length && merged[look].key !== group.key) look += 1;
      if (look === merged.length) return null;
      cursor = look + 1;
      return { from: merged[look].from, to: merged[look].to };
    });
    // Unmatched groups between two matched ones: room carved from both sides of the border between them.
    matched.forEach((part, g) => {
      if (part) return;
      const before = matched.slice(0, g).reverse().find(Boolean);
      const after = matched.slice(g + 1).find(Boolean);
      if (!before || !after) return;
      const border = (before.to + after.from) / 2;
      const half = ((groups[g].count + 1) * SLOT) / 2;
      matched[g] = { from: border - half, to: border + half };
      before.to = Math.min(before.to, border - half);
      after.from = Math.max(after.from, border + half);
    });
    if (!matched.every(Boolean) || groups.length === 0) return null;
    const placedAt: number[] = [];
    groups.forEach((group, g) => {
      const part = matched[g]!;
      const from = g === 0 ? Math.max(part.from, first.start) : part.from;
      const to = g === groups.length - 1 ? Math.min(part.to, first.end) : part.to;
      // The first group starts at the start of its part; later groups start one step in, so the stop at
      // the end of the previous part (the junction) is not repeated.
      const positions =
        g === 0 ? (group.count === 1 ? [to] : even(group.count, from, to)) : Array.from({ length: group.count }, (_, i) => from + ((i + 1) * (to - from)) / group.count);
      placedAt.push(...snapToValley(first.target, positions));
    });
    return placedAt;
  };
  let first = sorted[0];
  if (first) {
    let positions: number[] | null = null;
    for (const candidate of sorted) {
      positions = fit(candidate);
      if (positions) {
        first = candidate;
        break;
      }
    }
    first.positions = positions ?? even(first.line.stops.length, first.start, first.end);
  }
  const order = first ? [first, ...sorted.filter((entry) => entry !== first)] : sorted;

  // Step 2: the other lines, anchored on the stops they share with lines already placed.
  const placedPoint = new Map<string, Point[]>();
  const remember = (entry: (typeof entries)[number]) =>
    entry.line.stops.forEach((stop, i) => placedPoint.set(stop.stopId, [...(placedPoint.get(stop.stopId) ?? []), pointAt(entry.target.points, entry.positions[i])]));
  if (first) remember(first);
  for (const entry of order.slice(1)) {
    const count = entry.line.stops.length;
    const anchors: [number, number][] = [];
    entry.line.stops.forEach((stop, i) => {
      const known = placedPoint.get(stop.stopId);
      if (!known || !entry.samples.length) return;
      const spot = scale(known.reduce((sum, p) => add(sum, p), [0, 0] as Point), 1 / known.length);
      const nearest = entry.samples.reduce((x, y) => (distance(y.point, spot) < distance(x.point, spot) ? y : x));
      if (!anchors.length || nearest.s > anchors[anchors.length - 1][1]) anchors.push([i, nearest.s]);
    });
    const positions = new Array<number>(count);
    anchors.forEach(([i, s]) => (positions[i] = s));
    const bounds: [number, number][] = [[-1, entry.start], ...anchors, [count, entry.end]];
    for (let k = 1; k < bounds.length; k += 1) {
      const [i0, s0] = bounds[k - 1];
      const [i1, s1] = bounds[k];
      const free = i1 - i0 - 1;
      if (free <= 0) continue;
      const fromStart = i0 === -1;
      const toEnd = i1 === count;
      for (let j = 1; j <= free; j += 1) {
        let s: number;
        if (fromStart && toEnd) s = even(free, s0, s1)[j - 1];
        else if (fromStart) s = s0 + ((j - 1) * (s1 - s0)) / free;
        else if (toEnd) s = s0 + (j * (s1 - s0)) / free;
        else s = s0 + (j * (s1 - s0)) / (free + 1);
        positions[i0 + j] = s;
      }
    }
    entry.positions = positions;
    remember(entry);
  }

  const placed: PlacedLine[] = entries.map(({ line, target, positions, start, end }) => {
    const count = line.stops.length;
    return {
      lineId: line.lineId,
      designation: line.designation,
      colour: target.colour,
      shapeId: target.id,
      stops: line.stops.map((stop, i) => ({ ...stop, s: positions[i], point: round(pointAt(target.points, positions[i])) })),
      span: count ? [Math.max(0, positions[0] - TERMINAL), positions[count - 1] + TERMINAL] : [start, end],
    };
  });

  type Marker = Omit<PlacedStop, "point"> & { points: Point[] };
  const stops = new Map<string, Marker[]>();
  placed.forEach((line) => {
    const target = SHAPES.find((shape) => shape.id === line.shapeId)!;
    line.stops.forEach((stop, index) => {
      const markers = stops.get(stop.stopId) ?? [];
      let entry = markers.find((marker) => marker.points.some((point) => distance(point, stop.point) <= MERGE));
      if (!entry) {
        const slope = slopeAt(target.points, stop.s);
        entry = {
          key: markers.length === 0 ? stop.stopId : `${stop.stopId}#${markers.length + 1}`,
          stopId: stop.stopId,
          name: stop.name,
          points: [],
          lines: [],
          label: slope === "flat" ? "up" : slope === "down" ? "left" : "right",
          interchange: false,
        };
        markers.push(entry);
      }
      entry.points.push(stop.point);
      entry.lines.push({ lineId: line.lineId, designation: line.designation, colour: line.colour, position: index + 1, count: line.stops.length });
      stops.set(stop.stopId, markers);
    });
  });
  // A stop is an interchange where two lines that serve it part ways: on one of them, the stop before or
  // after it is not served by the other.
  const stopsOf = new Map(placed.map((line) => [line.lineId, line.stops.map((stop) => stop.stopId)]));
  // Stops that one line alone serves are passed over: a line that stops once more inside a stretch it shares does
  // not part ways with the other line there.
  const linesAt = new Map<string, number>();
  placed.forEach((line) => new Set(line.stops.map((stop) => stop.stopId)).forEach((id) => linesAt.set(id, (linesAt.get(id) ?? 0) + 1)));
  const partsWays = (stopId: string, lineIds: string[]) =>
    lineIds.some((a) =>
      lineIds.some((b) => {
        if (a === b) return false;
        const own = (stopsOf.get(a) ?? []).filter((id) => id === stopId || (linesAt.get(id) ?? 0) > 1);
        const other = new Set(stopsOf.get(b));
        const i = own.indexOf(stopId);
        return [own[i - 1], own[i + 1]].some((next) => next !== undefined && !other.has(next));
      }),
    );
  const result: PlacedStop[] = [...stops.values()].flat().map(({ points, ...stop }) => {
    const point = round(scale(points.reduce((sum, p) => add(sum, p), [0, 0] as Point), 1 / points.length));
    return { ...stop, point, interchange: stop.lines.length > 1 && partsWays(stop.stopId, stop.lines.map((line) => line.lineId)) };
  });
  // The marker of a line's stop: the one that lists this line.
  const markerOf = (lineId: string, stopId: string) =>
    result.find((stop) => stop.stopId === stopId && stop.lines.some((line) => line.lineId === lineId))!;
  placed.forEach((line) => {
    let afterInterchange = false;
    line.stops.forEach((placedStop, i) => {
      const stop = markerOf(line.lineId, placedStop.stopId);
      // At the bottom of a V the name goes below the tip, clear of both arms.
      const before = line.stops[i - 1] && markerOf(line.lineId, line.stops[i - 1].stopId);
      const after = line.stops[i + 1] && markerOf(line.lineId, line.stops[i + 1].stopId);
      if (stop.label === "up" && before && after && before.point[1] < stop.point[1] - 5 && after.point[1] < stop.point[1] - 5) {
        stop.label = "down";
      }
      // Going down from an interchange, the names of the shared stops that follow it move to the other side
      // of the lines, leaning above them like the names of the flat stretch they lead to, so they do not
      // stack under the names around the junction.
      if (stop.interchange) afterInterchange = true;
      else if (stop.label !== "left" && stop.label !== "right") afterInterchange = false;
      else if (afterInterchange && stop.label === "left" && stop.lines.length > 1) stop.label = "up";
    });
  });
  return { lines: placed, stops: result };
}
