"use client";

import gsap from "gsap";
import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";

/** How far the page scrolls before the glass is fully there. */
const FULL_AT = 96;

/**
 * The header across the whole width of the window, the brand in the left corner and the actions in the right one
 * (2026-12-04, @rodrigomanao). At the top of the page there is no glass at all; as the page scrolls under the
 * header, liquid glass (blur, a light fill and a soft shadow, no dividing line) eases in with the scroll
 * (GSAP), and eases out again on the way back up. With reduced motion it follows the scroll without easing. A soft
 * light follows the pointer across the glass (fine pointers only, set in CSS); everything inside is rendered by the
 * server.
 */
export default function GlassNav({ children }: { children: ReactNode }) {
  const bar = useRef<HTMLDivElement>(null);
  const glass = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const element = bar.current;
    const layer = glass.current;
    if (!element || !layer) return;
    const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // `--glass` (0 to 1) sets the blur, the fill and the shadow of the bar together (globals.css).
    const ease = reduced ? null : gsap.quickTo(element, "--glass", { duration: 0.45, ease: "power2.out" });
    const update = () => {
      const amount = Math.min(1, Math.max(0, window.scrollY / FULL_AT));
      if (ease) ease(amount);
      else element.style.setProperty("--glass", String(amount));
      element.dataset.scrolled = amount > 0.5 ? "true" : "false";
    };
    gsap.set(element, { "--glass": Math.min(1, window.scrollY / FULL_AT) });
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const layer = glass.current;
    if (!layer) return;
    const box = layer.getBoundingClientRect();
    layer.style.setProperty("--gx", `${event.clientX - box.left}px`);
    layer.style.setProperty("--gy", `${event.clientY - box.top}px`);
  }

  return (
    <div ref={bar} className="site-header__bar" data-scrolled="false" onPointerMove={onPointerMove}>
      {/* Only the pointer light: the frosted grain of `.glass` (a multiply blend) inside the bar stopped its blur. */}
      <span ref={glass} className="glass--nav site-header__glass" aria-hidden="true" />
      <div className="site-header__inner">{children}</div>
    </div>
  );
}
