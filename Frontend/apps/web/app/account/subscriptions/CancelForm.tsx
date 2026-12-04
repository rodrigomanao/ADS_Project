"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState } from "react";
import type { TargetKind } from "../../../lib/notifications-api";
import { cancelAction } from "./actions";
import { FORBIDDEN_TEXT, UNKNOWN_TEXT, type CancelState } from "./state";

const INITIAL: CancelState = { outcome: "idle" };

async function cancel(previous: CancelState, form: FormData): Promise<CancelState> {
  try {
    return await cancelAction(previous, form);
  } catch (failure) {
    unstable_rethrow(failure); // the redirect of an ended session
    return { outcome: "unknown" };
  }
}

/** Stops following; safe to repeat. The item leaves the list when the page is refreshed. */
export function CancelForm({ kind, targetId, label }: { kind: TargetKind; targetId: string; label: string }) {
  const [state, formAction, pending] = useActionState(cancel, INITIAL);

  return (
    <form action={formAction} className="follow__cancel">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="targetId" value={targetId} />
      {(state.outcome === "unknown" || state.outcome === "forbidden") && (
        <p role="alert" className="notice notice--error">
          {state.outcome === "unknown" ? UNKNOWN_TEXT : FORBIDDEN_TEXT}
        </p>
      )}
      <button type="submit" className="btn btn--outline" aria-label={`Stop following ${label}`} disabled={pending} aria-busy={pending}>
        Stop following
      </button>
    </form>
  );
}
