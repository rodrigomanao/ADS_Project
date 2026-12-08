"use client";

import gsap from "gsap";
import { useLayoutEffect, useRef, type ReactNode } from "react";

const ROWS = "tbody tr, .history-item, .validations__facts > div, .history-states li";

/**
 * The entrance of a staff record page's content (GSAP; transform and opacity only, ease-out). On the first showing
 * the filters rise in one after another; whenever the answer changes (`motionKey`: the query), the totals count up
 * from zero, their bar fills, and the first rows come in one after another. Nothing moves with reduced motion: the
 * resting state is what the server sent.
 */
export function StaffMotion({ motionKey, children }: { motionKey: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef(false);

  useLayoutEffect(() => {
    const root = box.current;
    if (!root || typeof window.matchMedia !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const context = gsap.context(() => {
      const timeline = gsap.timeline({ defaults: { ease: "power3.out" } });
      if (!shown.current) {
        const parts = root.querySelectorAll(".validations__filters > *");
        // fromTo, not from: a from() takes its end from where the element is when it starts, and a button whose CSS
        // transition was still moving it kept that offset (the "Show" button stayed 10 px low).
        if (parts.length)
          timeline.fromTo(
            parts,
            { y: 10, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.45, stagger: 0.04, clearProps: "transform,opacity" },
            0,
          );
      }
      root.querySelectorAll<HTMLElement>("[data-count]").forEach((number) => {
        const end = Number(number.dataset.count);
        if (!Number.isFinite(end) || end <= 0) return;
        const counter = { value: 0 };
        number.textContent = "0";
        timeline.to(
          counter,
          {
            value: end,
            duration: Math.min(1.1, 0.5 + end / 400),
            ease: "power2.out",
            onUpdate: () => {
              number.textContent = String(Math.round(counter.value));
            },
          },
          0.1,
        );
      });
      const bars = root.querySelectorAll(".totals-bar__part");
      if (bars.length)
        timeline.fromTo(
          bars,
          { scaleX: 0 },
          { scaleX: 1, duration: 0.8, stagger: 0.08, clearProps: "transform" },
          0.15,
        );
      const rows = [...root.querySelectorAll(ROWS)].slice(0, 24);
      if (rows.length)
        timeline.fromTo(
          rows,
          { y: 12, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.5,
            stagger: 0.03,
            clearProps: "transform,opacity",
          },
          0.12,
        );
    }, root);
    shown.current = true;
    return () => context.revert();
  }, [motionKey]);

  return (
    <div ref={box} className="staff-motion">
      {children}
    </div>
  );
}
