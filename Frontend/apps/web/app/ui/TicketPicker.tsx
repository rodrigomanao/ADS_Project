"use client";

import { useId, useRef } from "react";
import type { ValidatorTicket } from "../account/validate/attempt";
import { TIME } from "../account/validate/Outcome";
import { useBloom } from "./useBloom";

/** Tickets of one name; the first is the one used: the one that runs out first (a pass not started yet comes last). */
type Group = { key: string; ids: string[]; name: string; expiresAt: string | null; ticketType?: string };

const soonest = (a: ValidatorTicket, b: ValidatorTicket) =>
  (a.expiresAt === null ? 1 : 0) - (b.expiresAt === null ? 1 : 0) || (a.expiresAt ?? "").localeCompare(b.expiresAt ?? "");

function groupsOf(tickets: ValidatorTicket[]): Group[] {
  const byName = new Map<string, ValidatorTicket[]>();
  for (const ticket of tickets) byName.set(ticket.name, [...(byName.get(ticket.name) ?? []), ticket]);
  return [...byName.entries()].map(([name, same]) => {
    const ordered = [...same].sort(soonest);
    return { key: name, ids: ordered.map(({ id }) => id), name, expiresAt: ordered[0].expiresAt, ticketType: ordered[0].ticketType };
  });
}

type Props = {
  /** Visible heading of the choice, and the accessible name of the group. */
  label: string;
  tickets: ValidatorTicket[];
  /** The chosen ticket's id. */
  value: string;
  onChange: (ticketId: string) => void;
  disabled?: boolean;
  /** Pills on one line for narrow places (the map's stop card): the label and each state are for screen readers and
   * the pointer's tip only. */
  compact?: boolean;
};

/**
 * The passenger's active tickets as small cards to choose from (2026-12-07, @rodrigomanao; replaces a select in 007's
 * quick use and trip card): one card per kind of ticket, in its type's colour, with how many there are and the state of
 * the one that would be used (the one that runs out first): ready to use, or valid until a time. Radio buttons
 * underneath, so arrow keys move the choice; the chosen card blooms in its colour (GSAP).
 */
export function TicketPicker({ label, tickets, value, onChange, disabled, compact }: Props) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const groups = groupsOf(tickets);
  const chosen = groups.find((group) => group.ids.includes(value)) ?? groups[0];
  useBloom(box, chosen?.key ?? "", { duration: 0.45 });

  return (
    <div className={`ticket-picker${compact ? " ticket-picker--compact" : ""}`}>
      <span id={id} className={compact ? "visually-hidden" : "ticket-picker__label"}>
        {label}
      </span>
      <div ref={box} className="ticket-picker__options" role="radiogroup" aria-labelledby={id}>
        {groups.map((group) => {
          const isChosen = group === chosen;
          const state = group.expiresAt ? `Valid until ${TIME.format(new Date(group.expiresAt))}` : "Ready to use";
          return (
            <label
              key={group.key}
              className={`ticket-pick${isChosen ? " is-chosen" : ""}`}
              title={compact ? state : undefined}
              data-kind={group.ticketType}
              data-bloom={group.key}
            >
              <span className="bloom" aria-hidden="true">
                <span className="bloom__dot" />
              </span>
              <input
                type="radio"
                className="visually-hidden"
                name={id}
                value={group.ids[0]}
                checked={isChosen}
                disabled={disabled}
                onChange={() => onChange(group.ids[0])}
              />
              <span className="ticket-pick__dash" aria-hidden="true" />
              <span className="ticket-pick__text">
                <span className="ticket-pick__name">{group.name}</span>
                <span className={compact ? "visually-hidden" : "ticket-pick__state"}>{state}</span>
              </span>
              {group.ids.length > 1 && (
                <span className="ticket-pick__count" aria-label={`${group.ids.length} tickets`}>
                  ×{group.ids.length}
                </span>
              )}
            </label>
          );
        })}
      </div>
    </div>
  );
}
