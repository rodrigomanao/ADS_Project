"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState } from "react";
import { closeAction } from "./actions";
import type { CloseState } from "./state";

const TEXT: Record<Exclude<CloseState["outcome"], "idle" | "closed">, string> = {
  ended: "This disruption had already ended, so it was not closed.",
  "not-found": "This disruption does not exist.",
  forbidden: "Your profile may not close disruptions.",
  unknown: "The result is not known. Trying again is safe: only one closure is kept. If this repeats, sign in again.",
};

const INITIAL: CloseState = { outcome: "idle" };

async function close(previous: CloseState, form: FormData): Promise<CloseState> {
  try {
    return await closeAction(previous, form);
  } catch (failure) {
    unstable_rethrow(failure); // the redirect of an ended session
    return { outcome: "unknown" };
  }
}

/** Closing is safe to repeat. The message stays after the list is refreshed and the button is gone. */
export function CloseForm({ disruptionId, what, open }: { disruptionId: string; what: string; open: boolean }) {
  const [state, formAction, pending] = useActionState(close, INITIAL);

  return (
    <form action={formAction} className="disruption__close">
      <input type="hidden" name="disruptionId" value={disruptionId} />
      {state.outcome !== "idle" && state.outcome !== "closed" && (
        <p role="alert" className="notice notice--error">
          {TEXT[state.outcome]}
        </p>
      )}
      {open && (
        <button type="submit" className="btn btn--outline" aria-label={`Close: ${what}`} disabled={pending} aria-busy={pending}>
          Close
        </button>
      )}
    </form>
  );
}
