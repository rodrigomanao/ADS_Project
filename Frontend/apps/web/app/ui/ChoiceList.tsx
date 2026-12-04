"use client";

import { useId, useRef, type CSSProperties, type ReactNode } from "react";
import { useBloom } from "./useBloom";

export type Choice = { value: string; label: string; colour?: string; detail?: ReactNode };

type Props = {
  /** Visible label of the group, and its accessible name. */
  label: string;
  /** Form field name of the radio buttons. */
  name: string;
  options: Choice[];
  value: string;
  onChange: (value: string) => void;
};

/**
 * A short list of choices as rows with a colour mark (lines, directions), as on the occupancy board: radio buttons,
 * so arrow keys move between them and the form sends the chosen value. The chosen row blooms with its colour from
 * its mark (GSAP, `useBloom`); with reduced motion it simply shows it.
 */
export function ChoiceList({ label, name, options, value, onChange }: Props) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  useBloom(box, value);

  return (
    <div className="choice-field">
      <span id={id} className="disruption-form__label">
        {label}
      </span>
      <div ref={box} className="board-lines choice-list" role="radiogroup" aria-labelledby={id}>
        {options.map((option) => (
          <label
            key={option.value}
            className={`board-line${option.value === value ? " is-chosen" : ""}`}
            data-bloom={option.value}
            style={{ "--line": option.colour ?? "var(--ink)" } as CSSProperties}
          >
            <span className="bloom" aria-hidden="true">
              <span className="bloom__dot" />
            </span>
            <input
              type="radio"
              name={name}
              className="visually-hidden"
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            <span className="board-line__mark" aria-hidden="true" />
            <span className="board-line__name">{option.label}</span>
            {option.detail && <span className="choice-list__detail">{option.detail}</span>}
          </label>
        ))}
      </div>
    </div>
  );
}
