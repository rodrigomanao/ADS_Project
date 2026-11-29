"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";

/**
 * The floating frosted-glass bar of the header. A soft light follows the pointer across the glass
 * (fine pointers only, set in CSS); everything inside is rendered by the server.
 */
export default function GlassNav({ children }: { children: ReactNode }) {
  const bar = useRef<HTMLDivElement>(null);

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const element = bar.current;
    if (!element) return;
    const box = element.getBoundingClientRect();
    element.style.setProperty("--gx", `${event.clientX - box.left}px`);
    element.style.setProperty("--gy", `${event.clientY - box.top}px`);
  }

  return (
    <div ref={bar} className="glass glass--nav site-header__inner" onPointerMove={onPointerMove}>
      {children}
    </div>
  );
}
