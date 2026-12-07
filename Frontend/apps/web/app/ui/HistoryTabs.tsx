"use client";

import gsap from "gsap";
import Link from "next/link";
import { useLayoutEffect, useRef } from "react";

export type Tab = { id: string; label: string };

/**
 * Tabs as links, so each part is its own request and can fail alone (FR-015). A dark pill marks the current tab;
 * when another tab is opened it slides there from the one left (GSAP, transform only), none with reduced motion.
 */
export function HistoryTabs({ base, tabs, current }: { base: string; tabs: Tab[]; current: string }) {
  const nav = useRef<HTMLElement>(null);
  const last = useRef<{ x: number; w: number } | null>(null);

  useLayoutEffect(() => {
    const box = nav.current;
    const pill = box?.querySelector<HTMLElement>(".history-tabs__pill");
    const chosen = box?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!box || !pill || !chosen) return;
    const place = () => {
      const target = {
        x: chosen.offsetLeft,
        y: chosen.offsetTop,
        w: chosen.offsetWidth,
        h: chosen.offsetHeight,
      };
      gsap.set(pill, {
        x: target.x,
        y: target.y,
        width: target.w,
        height: target.h,
        scaleX: 1,
        opacity: 1,
      });
      return target;
    };
    const from = last.current;
    const target = place();
    const moves =
      typeof window.matchMedia === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (from && moves && from.x !== target.x) {
      gsap.fromTo(
        pill,
        { x: from.x, scaleX: from.w / target.w },
        {
          x: target.x,
          scaleX: 1,
          duration: 0.5,
          ease: "power3.out",
          overwrite: true,
        },
      );
    }
    last.current = { x: target.x, w: target.w };
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [current]);

  return (
    <nav ref={nav} className="history-tabs" aria-label="History parts">
      <span className="history-tabs__pill" aria-hidden="true" />
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          href={`${base}?tab=${tab.id}`}
          className="history-tabs__tab"
          aria-current={tab.id === current ? "page" : undefined}
          scroll={false}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
