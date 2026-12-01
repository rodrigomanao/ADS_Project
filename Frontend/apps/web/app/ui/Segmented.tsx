"use client";

import { useLayoutEffect, useRef } from "react";

export type SegmentedOption = { value: string; label: string; ariaLabel?: string; hint?: string; sub?: string; mark?: string };

type Props = {
  label: string;
  /** "tiles": a card per choice, its label large and a caption under it. */
  variant?: "pills" | "tiles";
  options: SegmentedOption[];
  value: string;
  onChange: (value: string) => void;
};

/**
 * A row of mutually exclusive choices; a pill in the current colour (`--line`) slides under the chosen one.
 * Buttons with `aria-pressed`, so each choice is announced with its state.
 */
export function Segmented({ label, options, value, onChange, variant = "pills" }: Props) {
  const group = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const box = group.current;
    const chosen = box?.querySelector<HTMLElement>('button[aria-pressed="true"]');
    if (!box || !chosen) return;
    const place = () => {
      box.style.setProperty("--pill-x", `${chosen.offsetLeft}px`);
      box.style.setProperty("--pill-y", `${chosen.offsetTop}px`);
      box.style.setProperty("--pill-w", `${chosen.offsetWidth}px`);
      box.style.setProperty("--pill-h", `${chosen.offsetHeight}px`);
    };
    place();
    const frame = requestAnimationFrame(() => box.classList.add("is-ready"));
    window.addEventListener("resize", place);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", place);
    };
  }, [value, options]);

  return (
    <div ref={group} className={`segmented segmented--${variant}`} role="group" aria-label={label}>
      <span className="segmented__pill" aria-hidden="true" />
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-label={option.ariaLabel}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.mark && (
            <span className="segmented__mark" title={option.mark}>
              <span className="visually-hidden">{option.mark}, </span>
            </span>
          )}
          <span className="segmented__label">{option.label}</span>
          {option.sub && <span className="segmented__sub">{option.sub}</span>}
          {option.hint && <span className="segmented__hint">{option.hint}</span>}
        </button>
      ))}
    </div>
  );
}
