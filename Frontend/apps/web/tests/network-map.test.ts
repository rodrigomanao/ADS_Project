// Feature 001 (RF-01, RF-02): placing core's lines and ordered stops on the network drawing, and the
// /api/network route that feeds the home page map.
import { describe, expect, it, vi } from "vitest";
import { distance, HUB, layoutNetwork, SHAPES, VIEW, type DataLine } from "../app/ui/network-geometry";
import { getLineStops, getLineStopsWithoutDirection, getLines } from "../lib/core-api";

vi.mock("../lib/core-api", () => ({ getLines: vi.fn(), getLineStops: vi.fn(), getLineStopsWithoutDirection: vi.fn() }));

// The network seeded by core (V3, corrected by V6 from the official Metro Mondego timetables, 2026-12-01):
// line-3 (U3) leaves line-2 at Arnado and does not stop at Aeminium.
const TRUNK = ["Portagem", "Parque", "Colégios", "Arregaça", "Norton de Matos", "São José", "Solum", "Fernando Namora", "Casa Branca",
  "Vale das Flores", "Portela", "Quinta da Ponte", "Ceira", "Sobral de Ceira", "Vale de Açor", "Trémoa", "Moinhos", "Lobazes",
  "Miranda do Corvo", "Corvo", "Padrão", "Meiral", "Lousã – Parque de Exposições", "Lousã – Estação", "Casal do Espírito Santo",
  "Casal de Santo António", "Serpins"];
const NORTH = ["República", "Mercado", "Câmara", "Loja de Cidadão"];
const WEST = ["Coimbra-B", "Casa do Sal", "Açude", "Arnado"];
const id = (name: string) => `stop-${name.normalize("NFKD").replace(/[^\x00-\x7f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
const line = (lineId: string, designation: string, names: string[]): DataLine => {
  const stops = names.map((name) => ({ stopId: id(name), name }));
  return {
    lineId,
    designation,
    stops,
    directions: [
      {
        directionId: `${lineId}-outbound`,
        originLabel: stops[0]?.name ?? "",
        destinationLabel: stops[stops.length - 1]?.name ?? "",
        stops,
      },
    ],
  };
};
const DEMO: DataLine[] = [
  line("line-1", "República – Serpins", [...NORTH, ...TRUNK]),
  line("line-2", "Coimbra-B – Serpins", [...WEST, "Aeminium", ...TRUNK]),
  line("line-3", "Coimbra-B – República", [...WEST, ...[...NORTH].reverse()]),
];

/** Distance travelled along a shape up to the point closest to `point`. */
function along(shapeId: string, point: [number, number]): number {
  const points = SHAPES.find((shape) => shape.id === shapeId)!.points;
  let travelled = 0;
  let best = { s: 0, d: Infinity };
  for (let i = 1; i < points.length; i += 1) {
    const [a, b] = [points[i - 1], points[i]];
    const length = distance(a, b);
    for (let t = 0; t <= length; t += 1) {
      const p: [number, number] = [a[0] + ((b[0] - a[0]) * t) / length, a[1] + ((b[1] - a[1]) * t) / length];
      const d = distance(p, point);
      if (d < best.d) best = { s: travelled + t, d };
    }
    travelled += length;
  }
  return best.s;
}

describe("layoutNetwork after staff changes (feature 003, US3)", () => {
  it("gives a stop one marker per line when staff move it to a different place on one line", () => {
    // Staff moved República on line 1 between Portagem and Parque; line 3 still ends there.
    const moved = [...NORTH.slice(1), "Portagem", "República", ...TRUNK.slice(1)];
    const layout = layoutNetwork([DEMO[0], DEMO[1], DEMO[2]].map((entry, i) => (i === 0 ? line("line-1", "República – Serpins", moved) : entry)));
    const markers = layout.stops.filter((item) => item.stopId === id("República"));

    expect(markers).toHaveLength(2);
    expect(new Set(markers.map((marker) => marker.key)).size).toBe(2);
    for (const marker of markers) {
      const [lineId] = marker.lines.map((entry) => entry.lineId);
      const own = layout.lines.find((placed) => placed.lineId === lineId)!.stops.find((item) => item.stopId === id("República"))!;
      expect(distance(marker.point, own.point)).toBeLessThan(1);
    }
  });

  // D-4 (spec FR-007, 2026-12-03): a new stop has a marker with its name, on its line's shape, between its
  // neighbours, apart from them; a stop that several lines use has one shared marker.
  const insertAfter = (names: string[], after: string, added: string) => {
    const at = names.indexOf(after) + 1;
    return [...names.slice(0, at), added, ...names.slice(at)];
  };
  const onShape = (shapeId: string, point: [number, number]) => {
    const points = SHAPES.find((shape) => shape.id === shapeId)!.points;
    const s = along(shapeId, point);
    let travelled = 0;
    for (let i = 1; i < points.length; i += 1) {
      const length = distance(points[i - 1], points[i]);
      if (s <= travelled + length) {
        const t = (s - travelled) / length;
        const p: [number, number] = [points[i - 1][0] + (points[i][0] - points[i - 1][0]) * t, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * t];
        return distance(p, point);
      }
      travelled += length;
    }
    return Infinity;
  };

  it("draws a new stop of one line on that line's shape, between its neighbours and apart from them", () => {
    const withNew = line("line-1", "República – Serpins", insertAfter([...NORTH, ...TRUNK], "Parque", "Paço do Conde"));
    const layout = layoutNetwork([withNew, DEMO[1], DEMO[2]]);
    const red = layout.lines.find((placed) => placed.lineId === "line-1")!;
    const marker = layout.stops.find((item) => item.name === "Paço do Conde")!;
    const at = (name: string) => red.stops.find((stop) => stop.name === name)!;

    expect(marker).toBeDefined();
    expect(marker.lines.map((entry) => entry.lineId)).toEqual(["line-1"]);
    expect(onShape(red.shapeId, marker.point)).toBeLessThan(1);
    expect(at("Paço do Conde").s).toBeGreaterThan(at("Parque").s);
    expect(at("Paço do Conde").s).toBeLessThan(at("Colégios").s);
    expect(distance(marker.point, at("Parque").point)).toBeGreaterThan(12);
    expect(distance(marker.point, at("Colégios").point)).toBeGreaterThan(12);
  });

  it("gives a new stop that two lines use one shared marker", () => {
    const red = line("line-1", "República – Serpins", insertAfter([...NORTH, ...TRUNK], "Parque", "Paço do Conde"));
    const blue = line("line-2", "Coimbra-B – Serpins", insertAfter([...WEST, "Aeminium", ...TRUNK], "Parque", "Paço do Conde"));
    const layout = layoutNetwork([red, blue, DEMO[2]]);
    const markers = layout.stops.filter((item) => item.name === "Paço do Conde");

    expect(markers).toHaveLength(1);
    expect(markers[0].lines.map((entry) => entry.lineId).sort()).toEqual(["line-1", "line-2"]);
  });

  it("draws a reordered stretch in its new order on every line that runs it, with shared markers", () => {
    const swap = (names: string[]) => names.map((name) => (name === "Parque" ? "Colégios" : name === "Colégios" ? "Parque" : name));
    const layout = layoutNetwork([
      line("line-1", "República – Serpins", swap([...NORTH, ...TRUNK])),
      line("line-2", "Coimbra-B – Serpins", swap([...WEST, "Aeminium", ...TRUNK])),
      DEMO[2],
    ]);
    for (const lineId of ["line-1", "line-2"]) {
      const placed = layout.lines.find((entry) => entry.lineId === lineId)!;
      const names = placed.stops.map((stop) => stop.name);
      expect(names.indexOf("Colégios")).toBeLessThan(names.indexOf("Parque"));
      const positions = placed.stops.map((stop) => along(placed.shapeId, stop.point));
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
    }
    expect(layout.stops.filter((item) => item.name === "Parque")).toHaveLength(1);
    expect(layout.stops.filter((item) => item.name === "Colégios")).toHaveLength(1);
  });

  // 2026-12-03, @hramos08 (screenshot): a stop added before República gave line 1 as many stops as line 2, and the map
  // then piled the stops from Portagem to Norton de Matos on top of each other.
  for (const [label, names] of [
    ["one stop before República", ["Helder", ...NORTH, ...TRUNK]],
    ["one stop in the middle of the trunk", insertAfter([...NORTH, ...TRUNK], "Parque", "Paço do Conde")],
    ["two new stops", ["Helder", "Pólo II", ...NORTH, ...TRUNK]],
  ] as const) {
    it(`keeps one marker per shared stop and no names on top of each other when line 1 gets ${label}`, () => {
      const layout = layoutNetwork([line("line-1", "República – Serpins", [...names]), DEMO[1], DEMO[2]]);
      for (const name of ["Portagem", "Parque", "Norton de Matos", "Serpins"]) {
        const markers = layout.stops.filter((item) => item.name === name);
        expect(markers, name).toHaveLength(1);
        expect(markers[0].lines.map((entry) => entry.lineId).sort(), name).toEqual(["line-1", "line-2"]);
      }
      for (const a of layout.stops) {
        for (const b of layout.stops) {
          if (a.name < b.name) expect(distance(a.point, b.point), `${a.name} / ${b.name}`).toBeGreaterThan(12);
        }
      }
    });
  }

  // 2026-12-03, @hramos08 (screenshot): line 2 got "Helder2" between Padrão and Meiral, which line 1 also runs, and line 1
  // got "Helder" before República. The map squeezed Helder2 against Meiral, put Helder on top of República and drew
  // Padrão, Meiral and República as interchanges, although the lines do not part ways there.
  it("gives a stop that one line adds inside a shared stretch its own room, and no new interchanges", () => {
    const layout = layoutNetwork([
      line("line-1", "República – Serpins", ["Helder", ...NORTH, ...TRUNK]),
      line("line-2", "Coimbra-B – Serpins", insertAfter([...WEST, "Aeminium", ...TRUNK], "Padrão", "Helder2")),
      DEMO[2],
    ]);
    const blue = layout.lines.find((placed) => placed.lineId === "line-2")!;
    const at = (name: string) => blue.stops.find((stop) => stop.name === name)!;

    for (const [name, lineIds] of [
      ["Padrão", ["line-1", "line-2"]],
      ["Meiral", ["line-1", "line-2"]],
      ["Portagem", ["line-1", "line-2"]],
      ["Serpins", ["line-1", "line-2"]],
      ["República", ["line-1", "line-3"]],
      ["Helder2", ["line-2"]],
      ["Helder", ["line-1"]],
    ] as const) {
      const markers = layout.stops.filter((item) => item.name === name);
      expect(markers, name).toHaveLength(1);
      expect(markers[0].lines.map((entry) => entry.lineId).sort(), name).toEqual(lineIds);
    }
    expect(layout.stops.filter((item) => item.interchange).map((item) => item.name).sort()).toEqual(["Arnado", "Loja de Cidadão", "Portagem"]);
    expect(at("Helder2").s).toBeGreaterThan(at("Padrão").s);
    expect(at("Helder2").s).toBeLessThan(at("Meiral").s);
    // As far from its neighbours as the other stops of the line are from theirs, so the names do not overlap.
    for (const a of layout.stops) {
      for (const b of layout.stops) {
        if (a.name < b.name) expect(distance(a.point, b.point), `${a.name} / ${b.name}`).toBeGreaterThan(24);
      }
    }
  });

  it("places a new stop that only one line serves", () => {
    const withNew = line("line-3", "Coimbra-B – República", [...WEST.slice(0, 3), "Paço Novo", "Arnado", ...[...NORTH].reverse()]);
    const layout = layoutNetwork([DEMO[0], DEMO[1], withNew]);
    const added = layout.stops.find((item) => item.name === "Paço Novo")!;

    expect(added.lines.map((entry) => entry.lineId)).toEqual(["line-3"]);
    expect(added.point[0]).toBeGreaterThan(0);
    expect(added.point[0]).toBeLessThan(VIEW.w);
  });
});

describe("layoutNetwork", () => {
  const layout = layoutNetwork(DEMO);
  const stop = (name: string) => layout.stops.find((item) => item.name === name)!;

  it("keeps core's order of the stops on every line and keeps them inside the view", () => {
    for (const placed of layout.lines) {
      const source = DEMO.find((item) => item.lineId === placed.lineId)!;
      expect(placed.stops.map((item) => item.stopId)).toEqual(source.stops.map((item) => item.stopId));
      const positions = placed.stops.map((item) => along(placed.shapeId, item.point));
      expect([...positions].sort((a, b) => a - b)).toEqual(positions);
      for (const { point } of placed.stops) {
        expect(point[0]).toBeGreaterThan(0);
        expect(point[0]).toBeLessThan(VIEW.w);
        expect(point[1]).toBeGreaterThan(0);
        expect(point[1]).toBeLessThan(VIEW.h);
      }
    }
  });

  it("puts a stop served by several lines in one place, listing every line with its position", () => {
    for (const name of ["Portagem", "Lobazes", "Serpins", "Arnado", "Coimbra-B", "Loja de Cidadão", "República"]) {
      const marks = layout.lines.flatMap((placed) => placed.stops.filter((item) => item.name === name).map((item) => item.point));
      expect(marks.length).toBeGreaterThan(1);
      for (const mark of marks) expect(distance(mark, marks[0])).toBeLessThan(30);
    }
    expect(stop("Portagem").lines).toEqual([
      expect.objectContaining({ lineId: "line-1", position: 5, count: 31 }),
      expect.objectContaining({ lineId: "line-2", position: 6, count: 32 }),
    ]);
  });

  it("marks as interchanges the stops where lines part ways, and keeps them near the junction of the drawing", () => {
    // line-3 leaves line-2 at Arnado and line-1 at Loja de Cidadão; line-1 joins line-2 at Portagem.
    expect(layout.stops.filter((item) => item.interchange).map((item) => item.name).sort()).toEqual(["Arnado", "Loja de Cidadão", "Portagem"]);
    // Aeminium, served only by line-2 between two shared stretches, gets its own room at the junction.
    expect(distance(stop("Aeminium").point, HUB)).toBeLessThan(60);
    expect(distance(stop("Aeminium").point, stop("Arnado").point)).toBeGreaterThan(40);
    expect(distance(stop("Aeminium").point, stop("Portagem").point)).toBeGreaterThan(20);
  });

  it("places the names as on the printed map", () => {
    expect(stop("Casa do Sal").label).toBe("left");
    expect(stop("Solum").label).toBe("up");
    expect(stop("Moinhos").label).toBe("left");
    expect(stop("Mercado").label).toBe("right");
    expect(stop("Casal de Santo António").label).toBe("right");
  });

  it("lists every stop once and keeps the stops of a line apart along the line", () => {
    expect(layout.stops).toHaveLength(36);
    for (const placed of layout.lines) {
      for (let i = 1; i < placed.stops.length; i += 1) {
        // The closest pair (16) is on the inside of the V's tip, where a line beside an outer one is shorter.
        expect(placed.stops[i].s - placed.stops[i - 1].s).toBeGreaterThan(12);
      }
    }
  });

  it("gives lines one to three their own shapes and leaves further lines off the drawing", () => {
    const many: DataLine[] = [1, 2, 3, 4].map((n) => ({ lineId: `l${n}`, designation: `L${n}`, stops: [{ stopId: `s${n}`, name: `S${n}` }] }));
    expect(layoutNetwork(many).lines.map((placed) => placed.shapeId)).toEqual(["red", "blue", "green"]);
  });
});

describe("GET /api/network", () => {
  it("returns every line with its ordered stops", async () => {
    vi.mocked(getLines).mockResolvedValue({
      kind: "success",
      data: DEMO.map(({ lineId, designation, directions }) => ({
        lineId,
        designation,
        directions: directions!.map(({ directionId, originLabel, destinationLabel }) => ({
          directionId,
          originLabel,
          destinationLabel,
        })),
      })),
    });
    vi.mocked(getLineStops).mockImplementation(async (lineId, directionId) => ({
      kind: "success",
      data: {
        lineId,
        directionId,
        stops: DEMO.find((line) => line.lineId === lineId)!.directions!.find((item) => item.directionId === directionId)!.stops,
      },
    }));
    const { GET } = await import("../app/api/network/route");

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ lines: DEMO });
  });

  it("places a line without directions with its whole-line stops, so the map keeps its stops", async () => {
    // No directions are seeded until 003 T009; core still answers the v1 whole-line stops.
    const line1 = DEMO.find((line) => line.lineId === "line-1")!;
    vi.mocked(getLines).mockResolvedValue({
      kind: "success",
      data: [{ lineId: line1.lineId, designation: line1.designation, directions: [] }],
    });
    vi.mocked(getLineStopsWithoutDirection).mockResolvedValue({
      kind: "success",
      data: { lineId: line1.lineId, stops: line1.stops },
    });
    const { GET } = await import("../app/api/network/route");

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      lines: [{ lineId: line1.lineId, designation: line1.designation, directions: [], stops: line1.stops }],
    });
    expect(getLineStopsWithoutDirection).toHaveBeenCalledWith("line-1");
  });

  it("answers 503 when a line without directions cannot load its stops", async () => {
    vi.mocked(getLines).mockResolvedValue({
      kind: "success",
      data: [{ lineId: "line-1", designation: "Line 1", directions: [] }],
    });
    vi.mocked(getLineStopsWithoutDirection).mockResolvedValue({ kind: "unavailable" });
    const { GET } = await import("../app/api/network/route");

    expect((await GET()).status).toBe(503);
  });

  it("reads the stops from core on every request and forbids caching, so a saved order shows at once (D-3)", async () => {
    vi.mocked(getLines).mockResolvedValue({
      kind: "success",
      data: [{ lineId: "line-1", designation: "Line 1", directions: [{ directionId: "outbound", originLabel: "A", destinationLabel: "C" }] }],
    });
    const A = { stopId: "stop-a", name: "A" };
    const B = { stopId: "stop-b", name: "B" };
    const C = { stopId: "stop-c", name: "C" };
    vi.mocked(getLineStops)
      .mockResolvedValueOnce({ kind: "success", data: { lineId: "line-1", directionId: "outbound", stops: [A, B, C] } })
      .mockResolvedValueOnce({ kind: "success", data: { lineId: "line-1", directionId: "outbound", stops: [A, C, B] } });
    const { GET } = await import("../app/api/network/route");

    const before = await GET();
    const after = await GET();

    expect(before.headers.get("Cache-Control")).toBe("no-store");
    expect((await before.json()).lines[0].stops.map((stop: { stopId: string }) => stop.stopId)).toEqual(["stop-a", "stop-b", "stop-c"]);
    expect((await after.json()).lines[0].stops.map((stop: { stopId: string }) => stop.stopId)).toEqual(["stop-a", "stop-c", "stop-b"]);
  });

  it("answers 503 when core is unavailable, so the map shows its unavailable state", async () => {
    vi.mocked(getLines).mockResolvedValue({ kind: "unavailable" });
    const { GET } = await import("../app/api/network/route");

    const response = await GET();

    expect(response.status).toBe(503);
  });

  it("answers 503 when one line's stops cannot be loaded", async () => {
    vi.mocked(getLines).mockResolvedValue({
      kind: "success",
      data: [{
        lineId: "line-1",
        designation: "Line 1",
        directions: [{ directionId: "outbound", originLabel: "A", destinationLabel: "B" }],
      }],
    });
    vi.mocked(getLineStops).mockResolvedValue({ kind: "unavailable" });
    const { GET } = await import("../app/api/network/route");

    expect((await GET()).status).toBe(503);
  });
});
