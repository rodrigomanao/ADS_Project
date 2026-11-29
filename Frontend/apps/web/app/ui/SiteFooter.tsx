/** Footer shared by every page. */
export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="glass site-footer__inner">
        <span>MetroIsJustABus · Automated Software Engineering project, 2026/2027</span>
        <span className="site-footer__lines" aria-hidden="true">
          <span style={{ background: "var(--line-red)" }} />
          <span style={{ background: "var(--line-blue)" }} />
          <span style={{ background: "var(--line-green)" }} />
        </span>
      </div>
    </footer>
  );
}
