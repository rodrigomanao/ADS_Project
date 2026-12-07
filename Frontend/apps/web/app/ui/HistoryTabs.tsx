"use client";

import gsap from "gsap";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";

export type Tab = { id: string; label: string };

/** The clip that shows only `tab` of the dark copy, as `inset(top right bottom left round radius)`. */
function clipFor(nav: HTMLElement, tab: HTMLElement): string {
  const top = tab.offsetTop;
  const left = tab.offsetLeft;
  const right = nav.clientWidth - left - tab.offsetWidth;
  const bottom = nav.clientHeight - top - tab.offsetHeight;
  return `inset(${top}px ${right}px ${bottom}px ${left}px round 999px)`;
}

/**
 * Tabs as links, so each part is its own request and can fail alone (FR-015). The current tab is drawn by a dark
 * copy of the row, white on ink, clipped to that tab: opening another tab slides the clip there (GSAP), so the
 * text turns white exactly where the dark reaches it. The clip moves on the click, not when the page answers.
 * None of it moves with reduced motion.
 */
export function HistoryTabs({ base, tabs, current }: { base: string; tabs: Tab[]; current: string }) {
  const nav = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(current);
  const [answered, setAnswered] = useState(current);
  const placed = useRef(false);

  // Back and forward in the browser change the tab without a click.
  if (answered !== current) {
    setAnswered(current);
    setShown(current);
  }

  useLayoutEffect(() => {
    const box = nav.current;
    const cover = box?.querySelector<HTMLElement>(".history-tabs__cover");
    const tab = box?.querySelector<HTMLElement>(`[data-tab="${shown}"]`);
    if (!box || !cover || !tab) return;
    const moves =
      typeof window.matchMedia === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const target = clipFor(box, tab);
    if (placed.current && moves) {
      gsap.to(cover, { clipPath: target, duration: 0.45, ease: "power3.out", overwrite: true });
    } else {
      gsap.set(cover, { clipPath: target });
    }
    placed.current = true;
    const place = () => gsap.set(cover, { clipPath: clipFor(box, tab) });
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [shown]);

  return (
    <nav ref={nav} className="history-tabs" aria-label="History parts">
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          data-tab={tab.id}
          href={`${base}?tab=${tab.id}`}
          className="history-tabs__tab"
          aria-current={tab.id === current ? "page" : undefined}
          scroll={false}
          onClick={() => setShown(tab.id)}
        >
          {tab.label}
        </Link>
      ))}
      <span className="history-tabs__cover" aria-hidden="true">
        {tabs.map((tab) => (
          <span key={tab.id} className="history-tabs__tab">
            {tab.label}
          </span>
        ))}
      </span>
    </nav>
  );
}
