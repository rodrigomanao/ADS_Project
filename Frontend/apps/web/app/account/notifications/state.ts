/** What a marking form shows after an attempt (009 FR-017, FR-018). */
export type MarkState = { outcome: "idle" | "read" | "forbidden" | "unknown" };

/** A whole number from 1 on, that JavaScript keeps exactly. */
export function isNotificationId(value: unknown): value is string {
  return typeof value === "string" && /^[1-9][0-9]*$/.test(value) && Number.isSafeInteger(Number(value));
}
