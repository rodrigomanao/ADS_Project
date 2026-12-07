import type { CSSProperties } from "react";

/**
 * A line that runs out: three stops, then the track stops short of a fourth (010; the 404 and error pages). Pure
 * SVG and CSS: the track draws once on load, then the last stop pulses; neither moves with reduced motion.
 */
export function LostLine({ colour = "var(--line-red)" }: { colour?: string }) {
  return (
    <svg className="lost-line" viewBox="0 0 320 60" aria-hidden="true" style={{ "--line": colour } as CSSProperties}>
      <path className="lost-line__track" d="M12 30 H196" />
      <path className="lost-line__gap" d="M214 30 H308" />
      {[12, 74, 136, 196].map((x, index) => (
        <circle key={x} className="lost-line__stop" cx={x} cy="30" r="8" style={{ "--n": index } as CSSProperties} />
      ))}
      <circle className="lost-line__missing" cx="308" cy="30" r="8" />
    </svg>
  );
}
