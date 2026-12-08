"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ToastNotification, UnreadAnswer } from "../api/notifications/unread/route";
import { BellIcon } from "./icons";
import { NotificationToast } from "./NotificationToast";

/** How often the number is asked again while the page stays open. */
const EVERY_MS = 30_000;
/** The sign-in a toast was already shown for (per browser), and the number last seen (per tab). */
const SHOWN_FOR = "metro:toast-session";
/** Sent on `window` by a page that changed what is unread (the inbox's "Mark as read"), so the badge follows at once. */
export const UNREAD_CHANGED = "metro:unread-changed";
const LAST_COUNT = "metro:unread-count";

function read(storage: () => Storage, key: string): string | null {
  try {
    return storage().getItem(key);
  } catch {
    return null;
  }
}

function write(storage: () => Storage, key: string, value: string) {
  try {
    storage().setItem(key, value);
  } catch {
    // Private windows may refuse storage: then a toast may show again, nothing else changes.
  }
}

/**
 * The bell in the header of a signed-in passenger (2026-12-04, @rodrigomanao): it leads to the notifications (009),
 * and a red badge shows how many are unread, as on a phone's app icon ("99+" above 99). The number is asked on each
 * page, when the tab comes back into view, when the inbox marks some as read, and every 30 seconds; when it is not
 * known, the bell shows no badge.
 *
 * A toast names the unread notifications twice only: right after signing in, and when a new one arrives (the number
 * goes up). Opening other pages or reloading shows none.
 */
export function NotificationBell() {
  const pathname = usePathname();
  const [unread, setUnread] = useState<number | null>(null);
  const [toast, setToast] = useState<{ key: number; items: ToastNotification[]; total: number; signedIn: boolean } | null>(null);
  const last = useRef<number | null>(null);

  useEffect(() => {
    let alive = true;
    const ask = async () => {
      try {
        const response = await fetch("/api/notifications/unread", { cache: "no-store" });
        const answer = response.ok ? ((await response.json()) as UnreadAnswer) : null;
        if (!alive) return;
        const count = typeof answer?.unread === "number" ? answer.unread : null;
        setUnread(count);
        if (count === null || !answer?.session) return;

        const before = last.current ?? (read(() => sessionStorage, LAST_COUNT) === null ? null : Number(read(() => sessionStorage, LAST_COUNT)));
        last.current = count;
        write(() => sessionStorage, LAST_COUNT, String(count));
        const signedIn = read(() => localStorage, SHOWN_FOR) !== answer.session;
        const arrived = !signedIn && before !== null && count > before;
        if (signedIn) write(() => localStorage, SHOWN_FOR, answer.session);
        if (count === 0 || (!signedIn && !arrived)) return;

        const latest = await fetch("/api/notifications/unread?latest=1", { cache: "no-store" });
        const detail = latest.ok ? ((await latest.json()) as UnreadAnswer) : null;
        if (!alive || !detail?.latest?.length) return;
        const items = arrived ? detail.latest.slice(0, Math.max(1, count - (before ?? 0))) : detail.latest;
        setToast({ key: Date.now(), items, total: arrived ? count - (before ?? 0) : count, signedIn });
      } catch {
        if (alive) setUnread(null);
      }
    };
    ask();
    const timer = window.setInterval(ask, EVERY_MS);
    const onShow = () => document.visibilityState === "visible" && ask();
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener(UNREAD_CHANGED, ask);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener(UNREAD_CHANGED, ask);
    };
  }, [pathname]);

  const count = unread ?? 0;
  const label = count > 0 ? `Notifications, ${count} unread` : "Notifications";
  return (
    <>
      <Link href="/account/notifications" className="header-bell" aria-label={label} title={label}>
        <BellIcon />
        {count > 0 && (
          <span key={count} className="header-bell__badge" aria-hidden="true">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </Link>
      {toast && (
        <NotificationToast
          key={toast.key}
          items={toast.items}
          total={toast.total}
          heading={toast.signedIn ? (toast.total === 1 ? "You have 1 unread notification" : `You have ${toast.total} unread notifications`) : toast.total === 1 ? "New notification" : `${toast.total} new notifications`}
          onClose={() => setToast(null)}
        />
      )}
    </>
  );
}
