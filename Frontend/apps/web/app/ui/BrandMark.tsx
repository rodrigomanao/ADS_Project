/** MetroIsJustABus mark: a route with three stops inside a rounded amber outline. Decorative; the name is text. */
export default function BrandMark() {
  return (
    <svg className="brand__mark" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <rect x="3" y="3" width="42" height="42" rx="14" fill="#ffffff" stroke="var(--accent)" strokeWidth="5" />
      <path
        d="M13 31 L19 31 Q24 31 24 26 L24 22 Q24 17 29 17 L35 17"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="13" cy="31" r="3.5" fill="var(--accent)" />
      <circle cx="35" cy="17" r="3.5" fill="var(--accent)" />
    </svg>
  );
}
