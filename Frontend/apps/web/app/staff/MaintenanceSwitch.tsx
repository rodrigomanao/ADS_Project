"use client";

import gsap from "gsap";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, type MouseEvent } from "react";
import { ClockIcon, MapIcon } from "../ui/icons";

const PAGES = [
  { key: "network", href: "/staff/network", label: "Network", Icon: MapIcon },
  { key: "timetables", href: "/staff/timetables", label: "Timetables", Icon: ClockIcon },
] as const;

/**
 * Switches between the two maintenance pages (feature 003; 2026-12-04, @rodrigomanao), at the top of the choice
 * card: two links in one pill. Going to the other page, the dark pill slides under it first (GSAP), then the page
 * changes; with reduced motion it changes at once.
 */
export function MaintenanceSwitch({ current }: { current: (typeof PAGES)[number]["key"] }) {
  const router = useRouter();
  const pill = useRef<HTMLSpanElement>(null);
  const going = useRef(false);

  function go(event: MouseEvent<HTMLAnchorElement>, href: string, index: number) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    const reduced = typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !pill.current) return;
    event.preventDefault();
    if (going.current) return;
    going.current = true;
    router.prefetch(href);
    gsap.to(pill.current, { xPercent: index * 100, duration: 0.28, ease: "power3.out", onComplete: () => router.push(href) });
  }

  const at = PAGES.findIndex((page) => page.key === current);
  return (
    <nav className="maint-switch" aria-label="Maintenance">
      <span ref={pill} className="maint-switch__pill" aria-hidden="true" style={{ transform: `translateX(${at * 100}%)` }} />
      {PAGES.map(({ key, href, label, Icon }, index) => (
        <Link
          key={key}
          href={href}
          className={`maint-switch__link${key === current ? " is-current" : ""}`}
          aria-current={key === current ? "page" : undefined}
          onClick={(event) => (key === current ? event.preventDefault() : go(event, href, index))}
        >
          <Icon />
          {label}
        </Link>
      ))}
    </nav>
  );
}
