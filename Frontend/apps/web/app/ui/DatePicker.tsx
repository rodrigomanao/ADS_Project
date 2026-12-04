"use client";

import gsap from "gsap";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from "./icons";

type Props = {
  /** Visible label of the field. */
  label: string;
  /** The chosen day, YYYY-MM-DD. */
  value: string;
  /** Today in Portugal, YYYY-MM-DD: marked in the calendar and offered as "Today". */
  today: string;
  onChange: (value: string) => void;
  /** Quick choices under the calendar, as days from today (default: today and yesterday). */
  shortcuts?: { label: string; days: number }[];
  /** Marks the field invalid and points to its message. */
  invalid?: boolean;
  describedBy?: string;
  /** The earliest day that may be chosen, YYYY-MM-DD; earlier days are shown but disabled. */
  min?: string;
};

const MONTHS = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const BUTTON = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const FULL = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
/** Weeks start on Monday, as in Portugal. */
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

/** Dates are handled at midnight UTC, so no time zone can move a day. */
const toDate = (text: string) => new Date(`${text}T00:00:00Z`);
const toText = (date: Date) => date.toISOString().slice(0, 10);
const addDays = (text: string, days: number) => toText(new Date(toDate(text).getTime() + days * 86_400_000));

function moves(): boolean {
  return typeof window.matchMedia === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The six weeks shown for a month: from the Monday on or before its first day. */
function weeksOf(year: number, month: number): string[] {
  const first = new Date(Date.UTC(year, month, 1));
  const back = (first.getUTCDay() + 6) % 7;
  const start = toText(new Date(first.getTime() - back * 86_400_000));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

/**
 * A date field in the site's style, replacing the browser's date picker: a button showing the chosen day that opens
 * a month calendar (weeks from Monday, today marked). Keyboard: arrows move by a day or a week, Page Up and Page
 * Down by a month, Home and End to the week's ends, Enter chooses, Escape closes. Motion (GSAP): the calendar opens
 * from its button and a month slides in from the side it comes from; none with reduced motion.
 */
export default function DatePicker({
  label,
  value,
  today,
  onChange,
  shortcuts = [
    { label: "Today", days: 0 },
    { label: "Yesterday", days: -1 },
  ],
  invalid,
  describedBy,
  min,
}: Props) {
  const ids = useId();
  const labelId = `${ids}-label`;
  const valueId = `${ids}-value`;
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(value || today);
  const [slide, setSlide] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const shown = toDate(focus);
  const year = shown.getUTCFullYear();
  const month = shown.getUTCMonth();
  const days = weeksOf(year, month);

  function openPanel() {
    setFocus(value || today);
    setSlide(0);
    setOpen(true);
  }

  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) requestAnimationFrame(() => trigger.current?.focus());
  }

  function choose(day: string) {
    if (min && day < min) return;
    onChange(day);
    close();
  }

  function moveTo(day: string) {
    const from = toDate(focus);
    const to = toDate(day);
    if (from.getUTCMonth() !== to.getUTCMonth() || from.getUTCFullYear() !== to.getUTCFullYear()) {
      setSlide(to > from ? 1 : -1);
    }
    setFocus(day);
  }

  function shiftMonth(step: number) {
    const target = new Date(Date.UTC(year, month + step, 1));
    const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    moveTo(toText(new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(shown.getUTCDate(), last)))));
  }

  function onGridKey(event: KeyboardEvent) {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (event.key in steps) moveTo(addDays(focus, steps[event.key]));
    else if (event.key === "PageUp") shiftMonth(-1);
    else if (event.key === "PageDown") shiftMonth(1);
    else if (event.key === "Home") moveTo(addDays(focus, -((toDate(focus).getUTCDay() + 6) % 7)));
    else if (event.key === "End") moveTo(addDays(focus, 6 - ((toDate(focus).getUTCDay() + 6) % 7)));
    else return;
    event.preventDefault();
  }

  // Keep keyboard focus on the focused day as it moves.
  useEffect(() => {
    if (open) grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus();
  }, [open, focus]);

  // Close on a press outside, and on Escape anywhere inside.
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  // The calendar grows out of its button.
  useLayoutEffect(() => {
    if (!open || !panel.current || !moves()) return;
    const tween = gsap.fromTo(
      panel.current,
      { opacity: 0, y: -6, scale: 0.96 },
      { opacity: 1, y: 0, scale: 1, duration: 0.32, ease: "power3.out", transformOrigin: "top left", clearProps: "all" },
    );
    return () => {
      tween.kill();
    };
  }, [open]);

  // A new month slides in from the side it comes from.
  const monthKey = `${year}-${month}`;
  useLayoutEffect(() => {
    if (!open || slide === 0 || !grid.current || !moves()) return;
    const tween = gsap.fromTo(
      grid.current,
      { opacity: 0, x: slide * 18 },
      { opacity: 1, x: 0, duration: 0.34, ease: "power3.out", clearProps: "opacity,transform" },
    );
    return () => {
      tween.kill();
    };
  }, [monthKey, open, slide]);

  return (
    <div
      ref={root}
      className="date-picker"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          close();
        }
      }}
    >
      <span className="date-picker__label" id={labelId}>
        {label}
      </span>
      <button
        ref={trigger}
        type="button"
        className="date-picker__button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-labelledby={`${labelId} ${valueId}`}
        data-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onClick={() => (open ? close() : openPanel())}
      >
        <CalendarIcon />
        <span id={valueId}>{value ? BUTTON.format(toDate(value)) : "Choose a day"}</span>
        {value === today && <span className="date-picker__today-tag">Today</span>}
      </button>
      {open && (
        <div ref={panel} className="date-picker__panel" role="dialog" aria-label={`Choose ${label.toLowerCase()}`}>
          <div className="date-picker__head">
            <button type="button" className="date-picker__nav" aria-label="Previous month" onClick={() => shiftMonth(-1)}>
              <ChevronLeftIcon />
            </button>
            <span className="date-picker__month" aria-live="polite">
              {MONTHS.format(new Date(Date.UTC(year, month, 1)))}
            </span>
            <button type="button" className="date-picker__nav" aria-label="Next month" onClick={() => shiftMonth(1)}>
              <ChevronRightIcon />
            </button>
          </div>
          <div className="date-picker__weekdays" aria-hidden="true">
            {WEEKDAYS.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div ref={grid} className="date-picker__grid" onKeyDown={onGridKey}>
            {days.map((day) => {
              const date = toDate(day);
              return (
                <button
                  key={day}
                  type="button"
                  data-day={day}
                  className="date-picker__day"
                  data-outside={date.getUTCMonth() !== month || undefined}
                  aria-label={FULL.format(date)}
                  aria-pressed={day === value}
                  aria-current={day === today ? "date" : undefined}
                  disabled={Boolean(min && day < min)}
                  tabIndex={day === focus ? 0 : -1}
                  onClick={() => choose(day)}
                >
                  {date.getUTCDate()}
                </button>
              );
            })}
          </div>
          <div className="date-picker__foot">
            {shortcuts
              .filter((shortcut) => !min || addDays(today, shortcut.days) >= min)
              .map((shortcut) => (
              <button
                key={shortcut.label}
                type="button"
                className="date-picker__shortcut"
                onClick={() => choose(addDays(today, shortcut.days))}
              >
                {shortcut.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
