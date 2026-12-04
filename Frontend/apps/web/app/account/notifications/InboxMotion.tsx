"use client";

import gsap from "gsap";
import { useLayoutEffect, useRef, type ReactNode } from "react";

/** The notifications settle in one after another when the page opens (GSAP); none of it with reduced motion. */
export function InboxMotion({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!box.current) return;
    if (typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const tween = gsap.fromTo(
      box.current.querySelectorAll(".inbox__list > li"),
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.4, ease: "power3.out", stagger: 0.05, delay: 0.15, clearProps: "opacity,transform" },
    );
    return () => {
      tween.kill();
    };
  }, []);
  return <div ref={box}>{children}</div>;
}
