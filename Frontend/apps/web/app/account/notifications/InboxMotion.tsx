"use client";

import gsap from "gsap";
import { useLayoutEffect, useRef, type ReactNode } from "react";

function moves(): boolean {
  return typeof window.matchMedia === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * The inbox opening (GSAP; 2026-12-04, @rodrigomanao): the timeline is drawn from the top, each notification's
 * node appears on it and its card slides out from it, one after another; with unread ones the summary's bell rings
 * once. None of it with reduced motion.
 */
export function InboxMotion({ unread, children }: { unread: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const list = box.current?.querySelector(".inbox__list");
    if (!list || !moves()) return;
    const timeline = gsap.timeline({ defaults: { ease: "power3.out" } });
    timeline.fromTo(list, { "--rail": 0 }, { "--rail": 1, duration: 0.7, ease: "power2.out" }, 0);
    timeline.fromTo(list.querySelectorAll(".inbox__day"), { opacity: 0, x: -6 }, { opacity: 1, x: 0, duration: 0.3, stagger: 0.12, clearProps: "opacity,transform" }, 0.05);
    timeline.fromTo(list.querySelectorAll(".inbox__node"), { scale: 0 }, { scale: 1, duration: 0.35, stagger: 0.07, ease: "back.out(2)", clearProps: "transform" }, 0.15);
    timeline.fromTo(
      list.querySelectorAll(".inbox-item"),
      { opacity: 0, x: -14 },
      { opacity: 1, x: 0, duration: 0.45, stagger: 0.07, clearProps: "opacity,transform" },
      0.2,
    );
    const bell = document.querySelector(".inbox-side__bell.has-unread svg");
    if (unread > 0 && bell) {
      timeline.fromTo(
        bell,
        { rotation: 0 },
        { keyframes: { rotation: [0, -16, 13, -9, 6, -3, 0] }, duration: 0.9, ease: "power1.inOut", transformOrigin: "50% 8%", clearProps: "transform" },
        0.45,
      );
    }
    return () => {
      timeline.kill();
    };
  }, [unread]);
  return <div ref={box}>{children}</div>;
}
