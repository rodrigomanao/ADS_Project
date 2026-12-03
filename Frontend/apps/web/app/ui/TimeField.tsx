"use client";

import { useId, useState } from "react";
import { MinusIcon, PlusIcon } from "./icons";

type Props = {
  /** Accessible name of the time box, for example "Start time". */
  label: string;
  /** HH:MM, 24 hours, or "" when not chosen. */
  value: string;
  onChange: (value: string) => void;
  /** Minutes the − and + buttons move by. */
  step?: number;
  invalid?: boolean;
  describedBy?: string;
};

const valid = (text: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(text);

/** Moves a time by some minutes, wrapping round midnight. */
export function shiftTime(time: string, minutes: number): string {
  const [h, m] = (valid(time) ? time : "00:00").split(":").map(Number);
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/**
 * A 24-hour time in the site's style, as the planner's clock: typed as HH:MM (digits only are enough: "930" is
 * 09:30), with − and + that move by a step and arrow keys that move by 5 minutes. No AM/PM in any locale.
 */
export default function TimeField({ label, value, onChange, step = 15, invalid, describedBy }: Props) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);

  const commit = (text: string) => {
    const digits = text.replace(/\D/g, "").slice(0, 4);
    const padded = digits.length <= 2 ? `${digits.padStart(2, "0")}00` : digits.padStart(4, "0");
    const time = `${padded.slice(0, 2)}:${padded.slice(2)}`;
    setDraft(null);
    if (digits.length > 0 && valid(time)) onChange(time);
  };

  return (
    <div className="time-field">
      <button
        type="button"
        className="time-field__step"
        aria-label={`${label}: ${step} minutes earlier`}
        onClick={() => onChange(shiftTime(value || "00:00", -step))}
      >
        <MinusIcon />
      </button>
      <input
        id={id}
        className="time-field__input"
        aria-label={label}
        inputMode="numeric"
        placeholder="--:--"
        maxLength={5}
        value={draft ?? value}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(event) => {
          const text = event.target.value;
          if (valid(text)) {
            setDraft(null);
            onChange(text);
          } else setDraft(text);
        }}
        onBlur={(event) => draft !== null && commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && draft !== null) {
            event.preventDefault();
            commit(draft);
          } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            onChange(shiftTime(value || "00:00", event.key === "ArrowUp" ? 5 : -5));
          }
        }}
      />
      <button
        type="button"
        className="time-field__step"
        aria-label={`${label}: ${step} minutes later`}
        onClick={() => onChange(shiftTime(value || "00:00", step))}
      >
        <PlusIcon />
      </button>
    </div>
  );
}
