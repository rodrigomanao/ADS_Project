"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState } from "react";
import type { ChangeType } from "../../../lib/notifications-api";
import { preferenceAction } from "./actions";
import { FORBIDDEN_TEXT, UNKNOWN_TEXT, type PreferenceState } from "./state";

const TEXT: Record<ChangeType, { name: string; hint: string }> = {
  DELAY: { name: "Delays", hint: "Trips run late" },
  CANCELLATION: { name: "Cancellations", hint: "Trips do not run" },
  DIVERSION: { name: "Diversions", hint: "Some stops are skipped" },
  STOP: { name: "Stops not served", hint: "A stop is closed" },
  SCHEDULE: { name: "Timetable changes", hint: "A new timetable starts" },
};

const INITIAL: PreferenceState = { outcome: "idle" };

async function save(previous: PreferenceState, form: FormData): Promise<PreferenceState> {
  try {
    return await preferenceAction(previous, form);
  } catch (failure) {
    unstable_rethrow(failure); // the redirect of an ended session
    return { outcome: "unknown" };
  }
}

/** One kind of change, on or off. The switch shows what is saved, so it moves only after the answer. */
export function PreferenceForm({ changeType, enabled }: { changeType: ChangeType; enabled: boolean }) {
  const [state, formAction, pending] = useActionState(save, INITIAL);
  const { name, hint } = TEXT[changeType];

  return (
    <form action={formAction} className="preference">
      <input type="hidden" name="changeType" value={changeType} />
      <input type="hidden" name="enabled" value={String(!enabled)} />
      <span className="preference__text">
        <span className="preference__name">{name}</span>
        <span className="preference__hint">{hint}</span>
      </span>
      <button type="submit" role="switch" className="preference__switch" aria-label={name} aria-checked={enabled} disabled={pending} aria-busy={pending}>
        <span className="preference__state">{enabled ? "On" : "Off"}</span>
        <span className="preference__track" aria-hidden="true">
          <span className="preference__thumb" />
        </span>
      </button>
      {(state.outcome === "unknown" || state.outcome === "forbidden") && (
        <p role="alert" className="notice notice--error">
          {state.outcome === "unknown" ? UNKNOWN_TEXT : FORBIDDEN_TEXT}
        </p>
      )}
    </form>
  );
}
