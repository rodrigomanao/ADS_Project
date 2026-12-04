"use client";

import { use } from "react";
import type { NotificationsResult, Unread } from "../../../lib/notifications-api";

/** How many notifications are not read; nothing when there are none or it is not known (FR-019). */
export function UnreadNumber({ answer }: { answer: Promise<NotificationsResult<Unread>> }) {
  const result = use(answer);
  if (result.kind !== "success" || result.data.unread === 0) return null;
  return <span className="account-follows__unread">{result.data.unread} unread</span>;
}
