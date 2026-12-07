/**
 * While a page is being prepared on the server (010, common states). It shows only after a short wait, so a fast
 * page never flashes it.
 */
export default function Loading() {
  return (
    <div className="page-loading" role="status">
      <span className="page-loading__dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span>Loading…</span>
    </div>
  );
}
