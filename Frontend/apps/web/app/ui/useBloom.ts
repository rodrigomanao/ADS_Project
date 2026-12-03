"use client";

import gsap from "gsap";
import { useLayoutEffect, useRef, type RefObject } from "react";

type Options = { duration?: number; ease?: string; fade?: number };

/**
 * The site's choice motion: when `key` changes, the `.bloom__dot` of the newly chosen option inside `container`
 * (found by `[data-bloom="<key>"]`) grows from its mark while the one left behind fades. Transform and opacity
 * only. The CSS of `.is-chosen > .bloom` holds the resting state, so reduced motion simply shows it.
 */
export function useBloom(container: RefObject<HTMLElement | null>, key: string, options: Options = {}) {
  const previous = useRef<string | null>(null);
  const { duration = 0.5, ease = "power3.out", fade = 0.22 } = options;

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = key;
    const reduce = typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!before || before === key || !container.current || reduce) return;
    const dot = (k: string) => container.current?.querySelector<HTMLElement>(`[data-bloom="${CSS.escape(k)}"] .bloom__dot`);
    const timeline = gsap.timeline({ defaults: { clearProps: "transform,opacity" } });
    const out = dot(before);
    const into = dot(key);
    if (out) timeline.fromTo(out, { scale: 1, opacity: 1 }, { opacity: 0, duration: fade, ease: "power1.out" }, 0);
    if (into) timeline.fromTo(into, { scale: 0.05, opacity: 0.4 }, { scale: 1, opacity: 1, duration, ease }, 0);
    return () => {
      timeline.kill();
    };
  }, [container, key, duration, ease, fade]);
}
