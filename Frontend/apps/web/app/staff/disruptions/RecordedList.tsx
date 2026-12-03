"use client";

import gsap from "gsap";
import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * The list of recorded disruptions. Items that were not there before (one just recorded) arrive with a short
 * amber light, so staff see where it went; the first paint does not animate. GSAP; none with reduced motion.
 */
export function RecordedList({ ids, children }: { ids: string[]; children: ReactNode }) {
  const list = useRef<HTMLUListElement>(null);
  const seen = useRef<Set<string> | null>(null);
  const key = ids.join("|");

  useLayoutEffect(() => {
    const before = seen.current;
    seen.current = new Set(ids);
    const reduce = typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!before || !list.current || reduce) return;
    const fresh = ids.filter((id) => !before.has(id));
    const timeline = gsap.timeline();
    for (const id of fresh) {
      const item = list.current.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
      if (!item) continue;
      timeline.fromTo(item, { opacity: 0, y: -10 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out", clearProps: "opacity,transform" }, 0);
      timeline.fromTo(
        item,
        { boxShadow: "0 0 0 3px rgba(242, 165, 45, 0.55)" },
        { boxShadow: "0 0 0 0px rgba(242, 165, 45, 0)", duration: 1.4, delay: 0.4, ease: "power2.out", clearProps: "boxShadow" },
        0,
      );
    }
    return () => {
      timeline.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` names the ids.
  }, [key]);

  return (
    <ul ref={list} className="disruptions__list" aria-label="Recorded disruptions">
      {children}
    </ul>
  );
}
