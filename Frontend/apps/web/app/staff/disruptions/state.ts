/** What the form shows after an attempt to record (FR-006, FR-007; P-09). */
export type CreateState = {
  /** Key of the next request: kept while the result is unknown or refused, new once it was used. */
  requestId: string;
  outcome: "idle" | "created" | "repeated" | "invalid" | "reused" | "forbidden" | "unknown";
  fieldErrors: Record<string, string>;
};

export function initialCreateState(requestId: string): CreateState {
  return { requestId, outcome: "idle", fieldErrors: {} };
}

/** What a disruption of the list shows after an attempt to close it (FR-008, FR-009). */
export type CloseState = { outcome: "idle" | "closed" | "ended" | "not-found" | "forbidden" | "unknown" };
