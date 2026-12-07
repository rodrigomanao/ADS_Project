"use client";

import gsap from "gsap";
import { useLayoutEffect, type RefObject } from "react";

/**
 * When `key` changes to something, the element rises into place (GSAP; 2026-12-07): a validation's answer, a new
 * panel. Nothing moves with reduced motion or without a key.
 */
export function useReveal(target: RefObject<HTMLElement | null>, key: unknown) {
  useLayoutEffect(() => {
    if (!key || !target.current) return;
    if (typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const tween = gsap.fromTo(target.current, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.35, ease: "power3.out", clearProps: "opacity,transform" });
    return () => {
      tween.kill();
    };
  }, [key, target]);
}
