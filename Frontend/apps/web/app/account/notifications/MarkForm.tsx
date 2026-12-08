"use client";

import gsap from "gsap";
import { unstable_rethrow } from "next/navigation";
import { useActionState, useEffect } from "react";
import { CheckIcon } from "../../ui/icons";
import { UNREAD_CHANGED } from "../../ui/NotificationBell";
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

/**
 * While the page asks to mark them (2026-12-04, @rodrigomanao): each notification's red dot and "Unread" label fade
 * and its node on the timeline empties (GSAP); the page then shows them as read. Nothing moves with reduced motion.
 */
function settle(ids: number[]) {
  if (typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const id of ids) {
    const entry = document.querySelector<HTMLElement>(`.inbox__entry[data-id="${id}"]`);
    if (!entry) continue;
    entry.classList.add("is-marking");
    gsap.to(entry.querySelectorAll(".inbox-item__state"), { opacity: 0.35, scale: 0.92, duration: 0.25, ease: "power2.out" });
    gsap.fromTo(entry.querySelectorAll(".inbox__node"), { scale: 1 }, { keyframes: { scale: [1, 1.35, 1] }, duration: 0.45, ease: "power2.out" });
  }
}

/** Marks the notifications given as read; safe to repeat. It leaves the page when they are read. */
export function MarkForm({ ids, text, label }: { ids: number[]; text: string; label?: string }) {
  const [state, formAction, pending] = useActionState(mark, INITIAL);

  // The header's bell asks again for the number, instead of keeping the old one until the next page.
  useEffect(() => {
    if (state.outcome === "read") window.dispatchEvent(new Event(UNREAD_CHANGED));
  }, [state]);

  return (
    <form action={formAction} className="inbox-mark" onSubmit={() => settle(ids)}>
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
