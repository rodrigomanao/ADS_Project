"use client";

import gsap from "gsap";
import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * The list of owned tickets. On arrival the rows settle in one after the other (GSAP, 40ms apart, as the site's
 * lists), once; nothing moves on scroll, and nothing moves with reduced motion.
 */
export default function OwnedTickets({ children }: { children: ReactNode }) {
  const list = useRef<HTMLOListElement>(null);

  useLayoutEffect(() => {
    const reduce = typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!list.current || reduce) return;
    const tween = gsap.from(list.current.querySelectorAll(":scope > li"), {
      opacity: 0,
      y: 12,
      duration: 0.5,
      ease: "power3.out",
      stagger: 0.04,
      delay: 0.25,
      clearProps: "opacity,transform",
    });
    return () => {
      tween.revert();
    };
  }, []);

  return (
    <ol ref={list} className="owned-list" aria-label="My tickets">
      {children}
    </ol>
  );
}
