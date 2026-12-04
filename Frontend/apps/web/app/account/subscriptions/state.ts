/** What each form shows after an attempt (009 FR-001 to FR-007). */
export type FollowState = {
  outcome: "idle" | "subscribed" | "already" | "choose" | "not-found" | "network-unavailable" | "forbidden" | "unknown";
  label?: string;
};
export type CancelState = { outcome: "idle" | "cancelled" | "forbidden" | "unknown" };
export type PreferenceState = { outcome: "idle" | "saved" | "forbidden" | "unknown" };

export const UNKNOWN_TEXT = "The result is not known. Trying again is safe.";
export const FORBIDDEN_TEXT = "Your profile may not do this.";

/** A trip that can be followed. */
export type TripChoice = { tripId: string; text: string };
export type TripChoices = { kind: "ready"; trips: TripChoice[] } | { kind: "unavailable" };
