"use client";

import { useState } from "react";
import DatePicker from "./DatePicker";
import { Segmented, type SegmentedOption } from "./Segmented";

// The site's own date and choice fields inside plain GET forms (server pages): each keeps its value in a hidden
// field of the same name, so the form sends it as before.

/** A day for a filter form, chosen in the site's calendar. */
export function FormDate({ name, label, value, today }: { name: string; label: string; value: string; today: string }) {
  const [day, setDay] = useState(value);
  return (
    <div className="field field--date">
      <DatePicker label={label} value={day} today={today} onChange={setDay} />
      <input type="hidden" name={name} value={day} />
    </div>
  );
}

/** A short choice for a filter form, as pills with a sliding mark. */
export function FormChoice({
  name,
  label,
  options,
  value,
}: {
  name: string;
  label: string;
  options: SegmentedOption[];
  value: string;
}) {
  const [chosen, setChosen] = useState(value);
  return (
    <div className="field field--choice">
      <span className="date-picker__label" aria-hidden="true">
        {label}
      </span>
      <Segmented label={label} options={options} value={chosen} onChange={setChosen} />
      <input type="hidden" name={name} value={chosen} />
    </div>
  );
}
