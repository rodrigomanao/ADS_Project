"use client";

import gsap from "gsap";
import { useLayoutEffect, useRef, type ReactNode } from "react";

type Props = { title: string; children: ReactNode; onDone: () => void };

/**
 * A change that was saved, as a confirmed ticket purchase shows it: the card slides in where the review was, the
 * circle settles and the tick is drawn (GSAP). With reduced
 * motion the card simply shows. It takes the focus, so a screen reader hears the result.
 */
export function SavedCard({ title, children, onDone }: Props) {
  const card = useRef<HTMLElement>(null);
  const tick = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    card.current?.focus({ preventScroll: true });
    card.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
    if (typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timeline = gsap.timeline();
    if (card.current) timeline.fromTo(card.current, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out", clearProps: "opacity,transform" });
    const circle = tick.current?.querySelector("circle");
    const mark = tick.current?.querySelector("path");
    if (circle) timeline.fromTo(circle, { scale: 0.6, opacity: 0, transformOrigin: "50% 50%" }, { scale: 1, opacity: 1, duration: 0.45, ease: "power3.out" }, 0.1);
    if (mark) {
      const length = mark.getTotalLength();
      timeline.fromTo(mark, { strokeDasharray: length, strokeDashoffset: length }, { strokeDashoffset: 0, duration: 0.45, ease: "power2.out" }, 0.3);
    }
    return () => {
      timeline.kill();
    };
  }, []);

  return (
    <section ref={card} tabIndex={-1} className="glass glass--card maint-saved" aria-label="Saved">
      <svg ref={tick} className="checkout__tick maint-saved__tick" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="22" />
        <path d="m15 24.5 6 6 12-13" />
      </svg>
      <div role="status" className="maint-saved__text">
        <p className="maint-saved__title">{title}</p>
        <p className="maint-saved__body">{children}</p>
      </div>
      <button type="button" className="btn btn--outline" onClick={onDone}>
        Keep editing
      </button>
    </section>
  );
}
