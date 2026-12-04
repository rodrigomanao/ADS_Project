"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { UnreadAnswer } from "../api/notifications/unread/route";
import { BellIcon } from "./icons";

/** How often the number is asked again while the page stays open. */
const EVERY_MS = 30_000;

/**
 * The bell in the header of a signed-in passenger (2026-12-04, @rodrigomanao): it leads to the notifications (009),
 * and a red badge shows how many are unread, as on a phone's app icon ("99+" above 99). The number is asked on each
 * page, when the tab comes back into view and every 30 seconds; when it is not known, the bell shows no badge.
 */
export function NotificationBell() {
  const pathname = usePathname();
  const [unread, setUnread] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    const ask = () =>
      fetch("/api/notifications/unread", { cache: "no-store" })
        .then((response) => (response.ok ? (response.json() as Promise<UnreadAnswer>) : null))
        .then((answer) => alive && setUnread(typeof answer?.unread === "number" ? answer.unread : null))
        .catch(() => alive && setUnread(null));
    ask();
    const timer = window.setInterval(ask, EVERY_MS);
    const onShow = () => document.visibilityState === "visible" && ask();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [pathname]);

  const count = unread ?? 0;
  const label = count > 0 ? `Notifications, ${count} unread` : "Notifications";
  return (
    <Link href="/account/notifications" className="header-bell" aria-label={label} title={label}>
      <BellIcon />
      {count > 0 && (
        <span key={count} className="header-bell__badge" aria-hidden="true">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
