"use client";

import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";

/**
 * The header's bar of liquid glass, the whole width of the window (2026-12-04, @rodrigomanao: no longer a floating
 * box). The brand sits in the left corner and the actions in the right one. At the top of the page the glass is light; once the page
 * scrolls under it, it thickens and casts a soft shadow (`data-scrolled`). A soft light follows the pointer across
 * the glass (fine pointers only, set in CSS); everything inside is rendered by the server.
 */
export default function GlassNav({ children }: { children: ReactNode }) {
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = bar.current;
    if (!element) return;
    const update = () => {
      element.dataset.scrolled = window.scrollY > 8 ? "true" : "false";
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const element = bar.current;
    if (!element) return;
    const box = element.getBoundingClientRect();
    element.style.setProperty("--gx", `${event.clientX - box.left}px`);
    element.style.setProperty("--gy", `${event.clientY - box.top}px`);
  }

  return (
    <div ref={bar} className="glass glass--nav site-header__bar" data-scrolled="false" onPointerMove={onPointerMove}>
      <div className="site-header__inner">{children}</div>
    </div>
  );
}
