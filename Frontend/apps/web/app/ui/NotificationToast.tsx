"use client";

import gsap from "gsap";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { ToastNotification } from "../api/notifications/unread/route";
import { BellIcon, CloseIcon } from "./icons";

/** How long a toast stays when nobody points at it or focuses it. */
const STAYS_MS = 7000;

function moves(): boolean {
  return typeof window.matchMedia === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

type Props = { heading: string; items: ToastNotification[]; total: number; onClose: () => void };

/**
 * A toast in the corner with the newest unread notifications (2026-12-04, @rodrigomanao): it slides in, stays
 * seven seconds (longer while the pointer or the focus is on it), and slides out; "See all" opens the notifications.
 * Screen readers hear it once (`role="status"`). With reduced motion it simply shows and goes.
 */
export function NotificationToast({ heading, items, total, onClose }: Props) {
  const box = useRef<HTMLElement>(null);
  const timer = useRef<number | null>(null);
  const leaving = useRef(false);

  const leave = () => {
    if (leaving.current) return;
    leaving.current = true;
    if (!box.current || !moves()) return onClose();
    gsap.to(box.current, { opacity: 0, y: 12, duration: 0.2, ease: "power2.in", onComplete: onClose });
  };
  const stop = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  const start = () => {
    stop();
    timer.current = window.setTimeout(leave, STAYS_MS);
  };

  useLayoutEffect(() => {
    if (!box.current || !moves()) return;
    const tween = gsap.fromTo(box.current, { opacity: 0, y: 16, scale: 0.98 }, { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: "power3.out", clearProps: "transform,opacity" });
    return () => {
      tween.kill();
    };
  }, []);

  useEffect(() => {
    start();
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const more = total - items.length;
  // Drawn in the page's body: inside the header (which has a backdrop filter) a fixed box would stick to the header.
  return createPortal(
    <aside
      ref={box}
      className="toast"
      role="status"
      aria-label={heading}
      onMouseEnter={stop}
      onMouseLeave={start}
      onFocus={stop}
      onBlur={start}
    >
      <span className="toast__icon" aria-hidden="true">
        <BellIcon />
      </span>
      <div className="toast__body">
        <p className="toast__heading">{heading}</p>
        <ul className="toast__list">
          {items.map((item) => (
            <li key={item.id}>
              <strong>{item.title}</strong> · {item.detail}
            </li>
          ))}
        </ul>
        {more > 0 && <p className="toast__more">and {more} more</p>}
        <Link href="/account/notifications" className="toast__link" onClick={leave}>
          See all
        </Link>
      </div>
      <button type="button" className="toast__close" aria-label="Close" onClick={leave}>
        <CloseIcon />
      </button>
    </aside>,
    document.body,
  );
}
