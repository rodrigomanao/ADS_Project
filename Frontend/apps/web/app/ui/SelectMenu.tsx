"use client";

import gsap from "gsap";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { CheckIcon } from "./icons";

type Option = { value: string; label: string; disabled: boolean; group?: string };
type Menu = { select: HTMLSelectElement; options: Option[]; label: string; above: boolean; style: CSSProperties };

const GAP = 6;
const MOST = 320;

function moves(): boolean {
  return typeof window.matchMedia === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** A select the menu takes over: one choice at a time, shown as a field, and not opted out. */
function handled(target: EventTarget | null): target is HTMLSelectElement {
  return (
    target instanceof HTMLSelectElement &&
    !target.multiple &&
    target.size <= 1 &&
    !target.disabled &&
    !target.closest("[data-native-select]")
  );
}

function optionsOf(select: HTMLSelectElement): Option[] {
  return Array.from(select.options).map((option) => ({
    value: option.value,
    label: option.label || option.text,
    disabled: option.disabled,
    group: option.parentElement instanceof HTMLOptGroupElement ? option.parentElement.label : undefined,
  }));
}

function labelOf(select: HTMLSelectElement): string {
  const named = select.getAttribute("aria-label");
  if (named) return named;
  const by = select.getAttribute("aria-labelledby");
  const text = by
    ?.split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ")
    .trim();
  return text || select.labels?.[0]?.textContent?.trim() || "Choose";
}

/** Below the field when it fits, otherwise above when there is more room there; never wider than the window. */
function placeFor(select: HTMLSelectElement, count: number): Pick<Menu, "above" | "style"> {
  const rect = select.getBoundingClientRect();
  const want = Math.min(MOST, count * 44 + 12);
  const below = window.innerHeight - rect.bottom - GAP - 12;
  const above = rect.top - GAP - 12;
  const up = below < want && above > below;
  const width = Math.min(rect.width, window.innerWidth - 24);
  return {
    above: up,
    style: {
      left: Math.max(12, rect.left),
      minWidth: width,
      maxWidth: window.innerWidth - 24,
      maxHeight: Math.max(120, Math.min(MOST, up ? above : below)),
      ...(up ? { bottom: window.innerHeight - rect.top + GAP } : { top: rect.bottom + GAP }),
    },
  };
}

/** Sets a select's value as a person would, so React's `onChange` and plain forms both see it. */
function choose(select: HTMLSelectElement, value: string) {
  if (select.value === value) return;
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set?.call(select, value);
  select.dispatchEvent(new Event("input", { bubbles: true }));
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

/**
 * Every single-choice `<select>` of the site opens this list instead of the browser's: rows in the site's style,
 * the chosen one marked, opening from its field (GSAP; transform and opacity, ease-out; none with reduced motion).
 * The `<select>` stays the real field: its label, its value in forms, `onChange`, and tests that drive it are
 * unchanged. The list is a `listbox`: arrows, Home and End move, typing a letter jumps, Enter or Space chooses,
 * Escape or Tab closes; a click outside closes it. A select inside `[data-native-select]` keeps the browser's list.
 */
export function SelectMenu() {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const closing = useRef(false);
  const current = useRef<Menu | null>(null);
  useLayoutEffect(() => {
    current.current = menu;
  });

  const open = useCallback((select: HTMLSelectElement) => {
    const options = optionsOf(select);
    if (options.length === 0) return;
    closing.current = false;
    setActive(Math.max(0, select.selectedIndex));
    setMenu({ select, options, label: labelOf(select), ...placeFor(select, options.length) });
  }, []);

  const close = useCallback((focusField: boolean) => {
    const box = list.current;
    if (focusField) current.current?.select.focus({ preventScroll: true });
    if (!box || !moves() || closing.current) {
      setMenu(null);
      return;
    }
    closing.current = true;
    gsap.to(box, {
      opacity: 0,
      scale: 0.98,
      duration: 0.12,
      ease: "power2.out",
      onComplete: () => {
        closing.current = false;
        setMenu(null);
      },
    });
  }, []);

  // Opening: a press or the opening keys on a select.
  useEffect(() => {
    const onPress = (event: MouseEvent | TouchEvent) => {
      if (!handled(event.target)) return;
      if ("button" in event && event.button !== 0) return;
      event.preventDefault();
      event.target.focus({ preventScroll: true });
      if (menu?.select === event.target) close(true);
      else open(event.target);
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!handled(event.target) || menu) return;
      if (event.key === " " || event.key === "Enter" || event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        open(event.target);
      }
    };
    document.addEventListener("mousedown", onPress, true);
    document.addEventListener("touchend", onPress, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onPress, true);
      document.removeEventListener("touchend", onPress, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [menu, open, close]);

  // While open: a press outside, scrolling the page or resizing closes it.
  useEffect(() => {
    if (!menu) return;
    const outside = (event: MouseEvent) => {
      const target = event.target as Node;
      // A press on a select is the opening handler's (it closes this list or opens that select's).
      if (list.current?.contains(target) || handled(target)) return;
      close(false);
    };
    const scrolled = (event: Event) => {
      if (list.current?.contains(event.target as Node)) return;
      close(false);
    };
    const resized = () => close(false);
    document.addEventListener("mousedown", outside);
    window.addEventListener("scroll", scrolled, true);
    window.addEventListener("resize", resized);
    return () => {
      document.removeEventListener("mousedown", outside);
      window.removeEventListener("scroll", scrolled, true);
      window.removeEventListener("resize", resized);
    };
  }, [menu, close]);

  // The entrance: the list unfolds from its field and the first rows follow.
  useLayoutEffect(() => {
    const box = list.current;
    if (!menu || !box) return;
    // As wide as its longest row (at least its field); moved left if that would leave the window.
    const overflow = box.getBoundingClientRect().right - (window.innerWidth - 12);
    if (overflow > 0) box.style.left = `${Math.max(12, box.offsetLeft - overflow)}px`;
    box.focus({ preventScroll: true });
    box.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
    if (!moves()) return;
    const timeline = gsap.timeline({ defaults: { ease: "power3.out" } });
    timeline.fromTo(
      box,
      { opacity: 0, y: menu.above ? 6 : -6, scale: 0.97 },
      { opacity: 1, y: 0, scale: 1, duration: 0.22, clearProps: "transform" },
    );
    const rows = Array.from(box.querySelectorAll(".select-menu__option")).slice(0, 10);
    timeline.fromTo(rows, { opacity: 0, y: 4 }, { opacity: 1, y: 0, duration: 0.2, stagger: 0.015 }, 0.03);
    return () => {
      timeline.kill();
    };
  }, [menu]);

  useEffect(() => {
    list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  if (!menu) return null;

  const enabled = menu.options.map((option, index) => (option.disabled ? -1 : index)).filter((index) => index >= 0);
  const step = (from: number, by: number) => {
    const at = enabled.indexOf(from);
    const next = at < 0 ? (by > 0 ? 0 : enabled.length - 1) : Math.min(enabled.length - 1, Math.max(0, at + by));
    return enabled[next] ?? from;
  };
  const pick = (index: number) => {
    const option = menu.options[index];
    if (!option || option.disabled) return;
    choose(menu.select, option.value);
    close(true);
  };

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, () => void> = {
      ArrowDown: () => setActive((index) => step(index, 1)),
      ArrowUp: () => setActive((index) => step(index, -1)),
      Home: () => setActive(enabled[0] ?? 0),
      End: () => setActive(enabled.at(-1) ?? 0),
      PageDown: () => setActive((index) => step(index, 8)),
      PageUp: () => setActive((index) => step(index, -8)),
      Enter: () => pick(active),
      " ": () => pick(active),
      Escape: () => close(true),
    };
    if (event.key === "Tab") {
      close(true);
      return;
    }
    const action = keys[event.key];
    if (action) {
      event.preventDefault();
      event.stopPropagation();
      action();
      return;
    }
    if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
      const now = Date.now();
      typed.current = {
        text: (now - typed.current.at < 700 ? typed.current.text : "") + event.key.toLowerCase(),
        at: now,
      };
      const found = enabled.find((index) => menu.options[index].label.toLowerCase().startsWith(typed.current.text));
      if (found !== undefined) setActive(found);
    }
  };

  const id = (index: number) => `select-menu-option-${index}`;

  return createPortal(
    <div
      ref={list}
      className="select-menu"
      data-above={menu.above || undefined}
      role="listbox"
      aria-label={menu.label}
      aria-activedescendant={id(active)}
      tabIndex={-1}
      style={menu.style}
      onKeyDown={onKey}
    >
      {menu.options.map((option, index) => (
        <div key={`${option.value}-${index}`} className="select-menu__row">
          {option.group && option.group !== menu.options[index - 1]?.group && (
            <div className="select-menu__group" aria-hidden="true">
              {option.group}
            </div>
          )}
          <div
            id={id(index)}
            data-index={index}
            className="select-menu__option"
            role="option"
            aria-selected={option.value === menu.select.value}
            aria-disabled={option.disabled || undefined}
            data-active={index === active || undefined}
            onMouseMove={() => !option.disabled && index !== active && setActive(index)}
            onClick={() => pick(index)}
          >
            <span className="select-menu__label">{option.label}</span>
            {option.value === menu.select.value && <CheckIcon />}
          </div>
        </div>
      ))}
    </div>,
    document.body,
  );
}
