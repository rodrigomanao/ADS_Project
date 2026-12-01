// Feature 001 (RF-01, RF-02): placing core's lines and ordered stops on the network drawing, and the
// /api/network route that feeds the home page map.
import { describe, expect, it, vi } from "vitest";
import { distance, layoutNetwork, SHAPES, VIEW, type DataLine } from "../app/ui/network-geometry";
import { getLineStops, getLines } from "../lib/core-api";

vi.mock("../lib/core-api", () => ({ getLines: vi.fn(), getLineStops: vi.fn() }));

// The network seeded by core's V3 migration (Metro Mondego diagram, 2026-11-29).
const TRUNK = ["Portagem", "Parque", "Colégios", "Arregaça", "Norton de Matos", "São José", "Solum", "Fernando Namora", "Casa Branca",
  "Vale das Flores", "Portela", "Quinta da Ponte", "Ceira", "Sobral de Ceira", "Vale de Açor", "Trémoa", "Moinhos", "Lobazes",
  "Miranda do Corvo", "Corvo", "Padrão", "Meiral", "Lousã – Parque de Exposições", "Lousã – Estação", "Casal do Espírito Santo",
  "Casal de Santo António", "Serpins"];
const NORTH = ["República", "Mercado", "Câmara", "Loja de Cidadão"];
const WEST = ["Coimbra-B", "Casa do Sal", "Açude", "Arnado", "Aeminium"];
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
  line("line-2", "Coimbra-B – Serpins", [...WEST, ...TRUNK]),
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
    for (const name of ["Portagem", "Lobazes", "Serpins", "Aeminium", "Coimbra-B", "Loja de Cidadão", "República"]) {
      const marks = layout.lines.flatMap((placed) => placed.stops.filter((item) => item.name === name).map((item) => item.point));
      expect(marks.length).toBeGreaterThan(1);
      for (const mark of marks) expect(distance(mark, marks[0])).toBeLessThan(30);
    }
    expect(stop("Portagem").lines).toEqual([
      expect.objectContaining({ lineId: "line-1", position: 5, count: 31 }),
      expect.objectContaining({ lineId: "line-2", position: 6, count: 32 }),
    ]);
  });

  it("marks the stop where the lines part ways as the interchange, at the junction of the drawing", () => {
    expect(stop("Aeminium").interchange).toBe(true);
    expect(layout.stops.filter((item) => item.interchange).map((item) => item.name)).toEqual(["Aeminium"]);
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
