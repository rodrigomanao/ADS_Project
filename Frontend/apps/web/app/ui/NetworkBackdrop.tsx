"use client";

import gsap from "gsap";
import { useEffect, useRef, useState } from "react";

/**
 * The bus network drawn behind every page: three lines that run side by side on shared sections, like a
 * schematic network map. The geometry and the stops are invented; it illustrates the product and is not
 * network data (that comes from feature 003).
 *
 * Motion (GSAP, once per visit because the layout persists across navigations): the lines are traced one
 * after the other like a pen on paper, the stops appear in order, then one bus per line runs its route and
 * waits a moment at every stop. The drawing never follows the pointer. With "reduce motion" the finished
 * drawing is shown and nothing moves; the buses can also be paused with the button (WCAG 2.2.2).
 */
type Point = [number, number];

const VIEW = { w: 1440, h: 900 };

// Centre lines of the shared corridors (45-degree bends). Ends lie outside the view.
const WEST: Point = [-60, 140];
const HUB: Point = [320, 520];
const NORTH: Point = [900, -60];
const SOUTH_A: Point = [440, 640];
const SOUTH_B: Point = [960, 640];
const VALLEY: Point = [1150, 830];
const EAST: Point = [1520, 460];

/** Lines and the side of the corridor each one runs on (positive: right of its direction of travel). */
const LINES: { id: string; colour: string; path: Point[]; side: number }[] = [
  { id: "green", colour: "var(--line-green)", path: [WEST, HUB, NORTH], side: -1 },
  { id: "blue", colour: "var(--line-blue)", path: [WEST, HUB, SOUTH_A, SOUTH_B, VALLEY, EAST], side: 1 },
  { id: "red", colour: "var(--line-red)", path: [EAST, VALLEY, SOUTH_B, SOUTH_A, HUB, NORTH], side: 1 },
];

const GAP = 8; // half the distance between two lines that share a corridor
const STOP_SPACING = 120;

const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1]];
const scale = (a: Point, k: number): Point => [a[0] * k, a[1] * k];
const unit = (a: Point): Point => scale(a, 1 / Math.hypot(a[0], a[1]));
const normal = (from: Point, to: Point): Point => {
  const [dx, dy] = unit(sub(to, from));
  return [-dy, dx];
};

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

const inView = ([x, y]: Point) => x >= 10 && x <= VIEW.w - 10 && y >= 10 && y <= VIEW.h - 10;
const round = ([x, y]: Point): Point => [Math.round(x * 10) / 10, Math.round(y * 10) / 10];

/** Stops in route order: evenly spaced along every segment, bends included. */
function stopsOf(points: Point[], hubIndex: number) {
  const stops: { point: Point; hub: boolean }[] = [];
  points.forEach((point, i) => {
    if (i > 0) {
      const from = points[i - 1];
      const count = Math.max(1, Math.round(Math.hypot(...sub(point, from)) / STOP_SPACING));
      for (let k = 1; k < count; k += 1) stops.push({ point: add(from, scale(sub(point, from), k / count)), hub: false });
    }
    stops.push({ point, hub: i === hubIndex });
  });
  return stops.filter((stop) => inView(stop.point)).map((stop) => ({ ...stop, point: round(stop.point) }));
}

const ROUTES = LINES.map((line) => {
  const points = offset(line.path, line.side * GAP);
  return { ...line, d: `M${points.map((p) => round(p).join(" ")).join(" L")}`, stops: stopsOf(points, line.path.indexOf(HUB)) };
});

export default function NetworkBackdrop() {
  const root = useRef<SVGSVGElement>(null);
  const buses = useRef<gsap.core.Timeline | null>(null);
  const [paused, setPaused] = useState(false);
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    const svg = root.current;
    if (!svg) return;
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const lines = gsap.utils.toArray<SVGPathElement>(".bd-line", svg);
      const stops = gsap.utils.toArray<SVGCircleElement>(".bd-stop", svg);
      const busNodes = gsap.utils.toArray<SVGGElement>(".bd-bus", svg);

      // Real lengths in pixels, so the dash trick behaves the same in every browser (Safari included).
      lines.forEach((line) => {
        const length = line.getTotalLength();
        gsap.set(line, { strokeDasharray: length, strokeDashoffset: length, opacity: 1 });
      });
      gsap.set(stops, { opacity: 0, scale: 0.9, transformOrigin: "50% 50%" });

      const all = gsap.timeline({ paused: true });
      busNodes.forEach((bus, index) => {
        const route = ROUTES[index].stops.map((stop) => stop.point);
        const trip = gsap.timeline({ repeat: -1, yoyo: true, delay: index * 0.7 });
        gsap.set(bus, { x: route[0][0], y: route[0][1] });
        route.slice(1).forEach((point, step) => {
          const distance = Math.hypot(...sub(point, route[step]));
          trip.to(bus, { x: point[0], y: point[1], duration: distance / 110, ease: "sine.inOut" });
          trip.to({}, { duration: 0.5 });
        });
        all.add(trip, 0);
      });
      buses.current = all;

      // Traced like a pen: one line after the other, then the stops in route order.
      const intro = gsap.timeline({ delay: 0.25 });
      lines.forEach((line, index) => {
        intro.to(line, { strokeDashoffset: 0, duration: 2.2, ease: "power1.inOut" }, index * 0.55);
      });
      intro
        .to(stops, { opacity: 1, scale: 1, duration: 0.3, ease: "power3.out", stagger: 0.03 }, 1.4)
        .to(busNodes, { opacity: 1, duration: 0.5, ease: "power2.out" })
        .add(() => {
          all.play();
          setMoving(true);
        }, "<");
    });
    return () => {
      media.revert();
      buses.current = null;
    };
  }, []);

  function toggle() {
    const timeline = buses.current;
    if (!timeline) return;
    timeline.paused(!paused);
    setPaused(!paused);
  }

  return (
    <>
      <svg ref={root} className="backdrop" viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        {ROUTES.map((line) => (
          <path key={line.id} className="bd-line" d={line.d} stroke={line.colour} />
        ))}
        {ROUTES.flatMap((line) =>
          line.stops.map(({ point, hub }) => (
            <circle
              key={`${line.id}-${point.join(",")}`}
              className="bd-stop"
              cx={point[0]}
              cy={point[1]}
              r={hub ? 7 : 4.5}
              fill="#ffffff"
              stroke={hub ? "var(--ink)" : "none"}
              strokeWidth={hub ? 3 : 0}
            />
          )),
        )}
        {ROUTES.map((line) => (
          <g key={line.id} className="bd-bus">
            <circle r="12" fill="#ffffff" stroke={line.colour} strokeWidth="5" />
            <circle r="4" fill={line.colour} />
          </g>
        ))}
      </svg>
      <div className="veil" aria-hidden="true" />
      {moving && (
        <button type="button" className="glass motion-toggle" aria-pressed={paused} aria-label="Pause background animation" onClick={toggle}>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            {paused ? <path d="M8 5v14l11-7Z" fill="currentColor" /> : <path d="M8 5h3v14H8zM13 5h3v14h-3z" fill="currentColor" />}
          </svg>
        </button>
      )}
    </>
  );
}
