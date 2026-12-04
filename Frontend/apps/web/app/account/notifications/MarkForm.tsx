"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState } from "react";
import { CheckIcon } from "../../ui/icons";
import { FORBIDDEN_TEXT, UNKNOWN_TEXT } from "../subscriptions/state";
import { markReadAction } from "./actions";
import type { MarkState } from "./state";

const INITIAL: MarkState = { outcome: "idle" };

async function mark(previous: MarkState, form: FormData): Promise<MarkState> {
  try {
    return await markReadAction(previous, form);
  } catch (failure) {
    unstable_rethrow(failure); // the redirect of an ended session
    return { outcome: "unknown" };
  }
}

/** Marks the notifications given as read; safe to repeat. It leaves the page when they are read. */
export function MarkForm({ ids, text, label }: { ids: number[]; text: string; label?: string }) {
  const [state, formAction, pending] = useActionState(mark, INITIAL);

  return (
    <form action={formAction} className="inbox-mark">
      {ids.map((id) => (
        <input key={id} type="hidden" name="notificationId" value={id} />
      ))}
      {(state.outcome === "unknown" || state.outcome === "forbidden") && (
        <p role="alert" className="notice notice--error">
          {state.outcome === "unknown" ? UNKNOWN_TEXT : FORBIDDEN_TEXT}
        </p>
      )}
      <button type="submit" className="btn btn--outline inbox-mark__button" aria-label={label} disabled={pending} aria-busy={pending}>
        <CheckIcon />
        {text}
      </button>
    </form>
  );
}
