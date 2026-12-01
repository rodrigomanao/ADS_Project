"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { SHAPES, VIEW, decorativeStops, wayAlong, type Point } from "./network-geometry";
import { setNetworkState, useNetworkState } from "./network-store";

gsap.registerPlugin(ScrollTrigger);

/**
 * The bus network drawn behind every page (shapes in `network-geometry.ts`).
 *
 * Motion (GSAP):
 * - Once per visit (the layout persists across navigations) the lines are traced one after the other like
 *   a pen on paper, the stops appear in order, then one bus per line runs its route and waits a moment at
 *   every stop.
 * - On the home page the map section registers a frame. While the page scrolls towards it, the whole
 *   drawing shrinks from full screen into that frame, the page around it clears, the lines that carry no
 *   data fade out and every other line draws back to its first and last stop, like a printed map. On the
 *   way, the decorative stops and buses cross-fade into the real stops from `core` and buses that stop at
 *   them; at the top of the page the drawing is exactly the decorative one.
 * With "reduce motion" the finished drawing is shown, nothing travels, and the drawing jumps into the
 * frame instead of shrinking.
 */
const stopKey = (shapeId: string, [x, y]: Point) => `${shapeId}-${x},${y}`;

export default function NetworkBackdrop() {
  const stage = useRef<HTMLDivElement>(null);
  const root = useRef<SVGSVGElement>(null);
  const introDone = useRef(false);
  const { layout, frame, selected } = useNetworkState();

  // Decorative stops (always) and the real stops from `core` (home page, shown as the map forms).
  const decor = useMemo(() => SHAPES.map((shape) => decorativeStops(shape)), []);
  const data = useMemo(() => {
    const interchanges = new Set(layout?.stops.filter((stop) => stop.interchange).map((stop) => stop.stopId) ?? []);
    return SHAPES.map((shape) => {
      const line = layout?.lines.find((placed) => placed.shapeId === shape.id);
      return (line?.stops ?? []).map((stop, i, all) => ({
        point: stop.point,
        hub: interchanges.has(stop.stopId),
        stopId: stop.stopId,
        // The way to the next stop along the line, corners included, for the bus.
        way: i < all.length - 1 ? wayAlong(shape.points, stop.s, all[i + 1].s) : undefined,
      }));
    });
  }, [layout]);
  const firstLineOf = (stopId: string) => layout?.lines.find((line) => line.stops.some((stop) => stop.stopId === stopId))?.shapeId;
  const emptyShapes = useMemo(
    () => new Set(layout ? SHAPES.filter((shape) => !layout.lines.some((line) => line.shapeId === shape.id)).map((shape) => shape.id) : []),
    [layout],
  );

  // Intro: trace the lines, then show the stops.
  useEffect(() => {
    const svg = root.current;
    if (!svg) return;
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const lines = gsap.utils.toArray<SVGPathElement>(".bd-line", svg);
      // Real lengths in pixels, so the dash trick behaves the same in every browser (Safari included).
      lines.forEach((line) => {
        const length = line.getTotalLength();
        gsap.set(line, { strokeDasharray: length, strokeDashoffset: length, opacity: 1 });
      });
      const intro = gsap.timeline({
        delay: 0.25,
        onComplete: () => {
          introDone.current = true;
          // Stops that were replaced while the lines were drawn (data arriving) are shown now.
          gsap.to(svg.querySelectorAll(".bd-stop"), { opacity: 1, duration: 0.35, ease: "power3.out", stagger: 0.02 });
        },
      });
      lines.forEach((line, index) => intro.to(line, { strokeDashoffset: 0, duration: 2.2, ease: "power1.inOut" }, index * 0.55));
      intro.to(".bd-stop", { opacity: 1, duration: 0.3, ease: "power3.out", stagger: 0.03 }, 1.4);
    });
    return () => media.revert();
  }, []);

  // Stops that appear later (the real stops arriving on the home page) fade in once the intro is over.
  useEffect(() => {
    const svg = root.current;
    if (!svg || !introDone.current) return;
    gsap.to(svg.querySelectorAll(".bd-data .bd-stop"), { opacity: 1, duration: 0.35, ease: "power3.out", stagger: 0.02, overwrite: true });
  }, [data]);

  // Buses, one per line, waiting a moment at every stop: the decorative ones (as at the top of every page)
  // and, on the home page, the ones running between the real stops. Each set is rebuilt when its stops change.
  useBuses(root, introDone, "decor", decor);
  useBuses(root, introDone, "data", data);

  // Home page: shrink the drawing into the map's frame as the page scrolls towards it.
  useEffect(() => {
    const box = stage.current;
    const svg = root.current;
    if (!box || !svg) return;
    if (!frame) {
      box.style.removeProperty("clip-path");
      box.style.removeProperty("--map");
      box.style.removeProperty("--dot");
      svg.style.removeProperty("transform");
      setNetworkState({ ready: false });
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Lines with data, with their full length and the part between their terminal stops.
    const trims = (layout?.lines ?? []).flatMap((line) => {
      const path = svg.querySelector<SVGPathElement>(`.bd-line[data-shape="${line.shapeId}"]`);
      return path ? [{ path, length: path.getTotalLength(), span: line.span }] : [];
    });
    const ease = gsap.parseEase("power2.inOut");
    let shown = -1;
    // Once the drawing sits in the frame it stays there while the page scrolls; it only grows back when
    // the page is scrolled most of the way back up to the hero.
    let docked = false;
    const UNDOCK = 0.35;
    const trigger = ScrollTrigger.create({ trigger: frame, start: "top 92%", end: "center 55%" });
    // The browser restores the scroll position after a reload without a scroll event: measure again.
    const remeasure = () => ScrollTrigger.refresh();
    window.addEventListener("load", remeasure);
    let last = "";

    const apply = () => {
      // Read the progress every frame instead of waiting for a scroll event (reload, restored position).
      const raw = trigger.progress;
      if (raw >= 0.999) docked = true;
      else if (raw < UNDOCK) docked = false;
      const target = docked ? 1 : raw;
      shown = reduce ? (target >= 0.5 ? 1 : 0) : shown < 0 ? target : shown + (target - shown) * 0.14;
      if (Math.abs(target - shown) < 0.0005) shown = target;
      const e = ease(shown);
      const rect = frame.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const cover = Math.max(vw / VIEW.w, vh / VIEW.h);
      const k = 1 + (rect.width / VIEW.w / cover - 1) * e;
      const dx = e * (rect.left + rect.width / 2 - vw / 2);
      const dy = e * (rect.top + rect.height / 2 - vh / 2);
      const trimmed = introDone.current || reduce;
      const key = `${e.toFixed(4)}|${rect.top.toFixed(1)}|${vw}|${vh}|${trimmed}`;
      if (key === last) return;
      last = key;
      svg.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${k})`;
      box.style.clipPath = `inset(${e * rect.top}px ${e * (vw - rect.right)}px ${e * (vh - rect.bottom)}px ${e * rect.left}px round ${e * 28}px)`;
      box.style.setProperty("--map", e.toFixed(4));
      // Stops and buses keep a readable size when the drawing gets small (a phone's map is a quarter scale).
      // Capped, so the many stops of a long line do not merge into a dashed line on a small screen.
      box.style.setProperty("--dot", Math.min(1.6, Math.max(1, 0.62 / (cover * k))).toFixed(3));
      // Draw each line back to its terminal stops (after the intro has finished tracing it).
      if (trimmed) {
        for (const { path, length, span } of trims) {
          const from = span[0] * e;
          const to = length - (length - Math.min(span[1], length)) * e;
          path.style.strokeDasharray = `0 ${from} ${Math.max(0, to - from)} ${length}`;
          path.style.strokeDashoffset = "0";
        }
      }
      setNetworkState({ ready: e > 0.985 });
    };
    gsap.ticker.add(apply);
    apply();
    return () => {
      gsap.ticker.remove(apply);
      window.removeEventListener("load", remeasure);
      trigger.kill();
      box.style.removeProperty("clip-path");
      box.style.removeProperty("--map");
      box.style.removeProperty("--dot");
      svg.style.removeProperty("transform");
      for (const { path, length } of trims) {
        path.style.strokeDasharray = `${length}`;
        path.style.strokeDashoffset = "0";
      }
      setNetworkState({ ready: false });
    };
  }, [frame, layout]);

  return (
    <>
      <div ref={stage} className="backdrop-stage" aria-hidden="true">
        <svg ref={root} className="backdrop" viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} preserveAspectRatio="xMidYMid slice" focusable="false">
          {[...SHAPES].reverse().map((shape) => (
            <path
              key={shape.id}
              data-shape={shape.id}
              className={`bd-line${emptyShapes.has(shape.id) ? " bd-line--empty" : ""}`}
              d={shape.d}
              stroke={shape.colour}
            />
          ))}
          <g className="bd-decor">
            {SHAPES.flatMap((shape, index) =>
              decor[index].map(({ point, hub }) => (
                <circle
                  key={stopKey(shape.id, point)}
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
            {SHAPES.map((shape) => (
              <Bus key={shape.id} colour={shape.colour} />
            ))}
          </g>
          <g className="bd-data">
            {SHAPES.flatMap((shape, index) =>
              data[index].map(({ point, hub, stopId }) => (
                <circle
                  key={stopKey(shape.id, point)}
                  className={`bd-stop${stopId === selected && firstLineOf(stopId) === shape.id ? " is-selected" : ""}`}
                  cx={point[0]}
                  cy={point[1]}
                  r={hub ? 7 : 4.5}
                  fill="#ffffff"
                  stroke={hub ? "var(--ink)" : "none"}
                  strokeWidth={hub ? 3 : 0}
                />
              )),
            )}
            {SHAPES.map((shape) => (
              <Bus key={shape.id} colour={shape.colour} />
            ))}
          </g>
        </svg>
        <div className="veil" />
      </div>
    </>
  );
}

function Bus({ colour }: { colour: string }) {
  return (
    <g className="bd-bus">
      <g className="bd-bus__body">
        <circle r="12" fill="#ffffff" stroke={colour} strokeWidth="5" />
        <circle r="4" fill={colour} />
      </g>
    </g>
  );
}

type Stop = { point: Point; hub: boolean; way?: Point[] };

/** One bus per shape of a set ("decor" or "data"), shuttling along its stops and waiting at each. */
function useBuses(root: RefObject<SVGSVGElement | null>, introDone: RefObject<boolean>, set: "decor" | "data", stops: Stop[][]) {
  useEffect(() => {
    const svg = root.current;
    if (!svg) return;
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.utils.toArray<SVGGElement>(`.bd-${set} .bd-bus`, svg).forEach((bus, index) => {
        const route = (stops[index] ?? []).map((stop) => stop.point);
        if (route.length < 2) {
          gsap.set(bus, { opacity: 0 });
          return;
        }
        gsap.set(bus, { x: route[0][0], y: route[0][1] });
        const trip = gsap.timeline({ repeat: -1, yoyo: true, delay: index * 0.7, paused: true });
        (stops[index] ?? []).slice(0, -1).forEach((stop, step) => {
          // Follow the line between two stops, bends included, easing in and out of each stop.
          const way = stop.way ?? [stop.point, route[step + 1]];
          const lengths = way.slice(1).map((p, i) => Math.hypot(p[0] - way[i][0], p[1] - way[i][1]));
          const total = lengths.reduce((sum, length) => sum + length, 0);
          const travel = { d: 0 };
          trip.to(travel, {
            d: total,
            duration: Math.max(0.35, total / 110),
            ease: "sine.inOut",
            onUpdate: () => {
              let left = travel.d;
              let i = 0;
              while (i < lengths.length - 1 && left > lengths[i]) left -= lengths[i++];
              const t = lengths[i] ? Math.min(1, left / lengths[i]) : 1;
              gsap.set(bus, { x: way[i][0] + (way[i + 1][0] - way[i][0]) * t, y: way[i][1] + (way[i + 1][1] - way[i][1]) * t });
            },
          });
          trip.to({}, { duration: 0.6 });
        });
        // The first time, the buses wait for the lines to be drawn.
        const start = () => {
          gsap.to(bus, { opacity: 1, duration: 0.5, ease: "power2.out" });
          trip.play();
        };
        if (introDone.current) start();
        else gsap.delayedCall(3.6, start);
      });
    });
    return () => media.revert();
  }, [root, introDone, set, stops]);
}
