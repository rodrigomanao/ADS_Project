"use client";

import gsap from "gsap";
import { useLayoutEffect, useMemo, useRef } from "react";
import type { ClosedStop } from "./api/network/notices/route";
import { SHAPES, VIEW, wayAlong, type NetworkLayout, type Point } from "./ui/network-geometry";

type Props = { layout: NetworkLayout; closed: ClosedStop[] };

/** A stretch of one line between two or more consecutive stops that are not served now. */
type Segment = { key: string; lineId: string; colour: string; d: string };

function moves(): boolean {
  return typeof window.matchMedia === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const path = (points: Point[]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" L")}`;

/** The stretches of each line whose consecutive stops are all closed (by that line or by every line). */
export function closedSegments(layout: NetworkLayout, closed: ClosedStop[]): Segment[] {
  const segments: Segment[] = [];
  for (const line of layout.lines) {
    const shape = SHAPES.find((item) => item.id === line.shapeId);
    if (!shape) continue;
    const shut = (stopId: string) => closed.some((item) => item.stopId === stopId && (item.lineId === null || item.lineId === line.lineId));
    let run: typeof line.stops = [];
    const flush = () => {
      if (run.length >= 2) {
        segments.push({
          key: `${line.lineId}-${run[0].stopId}-${run[run.length - 1].stopId}`,
          lineId: line.lineId,
          colour: line.colour,
          d: path(wayAlong(shape.points, run[0].s, run[run.length - 1].s)),
        });
      }
      run = [];
    };
    for (const stop of line.stops) {
      if (shut(stop.stopId)) run.push(stop);
      else flush();
    }
    flush();
  }
  return segments;
}

/**
 * Over the network map, the stretches of line out of service now (feature 004): the line is covered and a dashed
 * red track is drawn over it, so a run of stops that are not served reads as a broken stretch. Single closed stops
 * are marked on their own buttons. The stretch is drawn once with GSAP; none with reduced motion.
 */
export function MapClosures({ layout, closed }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const segments = useMemo(() => closedSegments(layout, closed), [layout, closed]);
  const keys = segments.map((segment) => segment.key).join("|");

  useLayoutEffect(() => {
    if (!svg.current || keys === "" || !moves()) return;
    const timeline = gsap.timeline({ delay: 0.3 });
    svg.current.querySelectorAll<SVGPathElement>(".map-closure__cover").forEach((cover) => {
      const length = cover.getTotalLength();
      timeline.fromTo(
        cover,
        { strokeDasharray: length, strokeDashoffset: length },
        { strokeDashoffset: 0, duration: 0.9, ease: "power2.inOut", clearProps: "strokeDasharray,strokeDashoffset" },
        0,
      );
    });
    timeline.fromTo(svg.current.querySelectorAll(".map-closure__track"), { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "power1.out" }, 0.55);
    return () => {
      timeline.kill();
    };
  }, [keys]);

  if (segments.length === 0) return null;
  return (
    <svg ref={svg} className="map-closures" viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} preserveAspectRatio="none" aria-hidden="true">
      {segments.map((segment) => (
        <g key={segment.key} className="map-closure">
          <path className="map-closure__cover" d={segment.d} />
          <path className="map-closure__track" d={segment.d} />
        </g>
      ))}
    </svg>
  );
}
