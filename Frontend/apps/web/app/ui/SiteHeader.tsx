import Link from "next/link";
import { areaFor, getSession } from "../../lib/session";
import SignOutButton from "../SignOutButton";
import BrandMark from "./BrandMark";
import GlassNav from "./GlassNav";
import { ShieldIcon, UserIcon } from "./icons";

/**
 * Header shared by every page: a floating frosted-glass bar, with the public tickets page (feature 006). Visitors see "Sign in" and "Register". Once
 * signed in, the header shows the area of the profile in the session (staff: "Staff area"; passenger:
 * "My account") and "Sign out". The session is read from the cookie only to choose the links; access is
 * still enforced by `proxy.ts` and by the services.
 */
export default async function SiteHeader() {
  const session = await getSession();
  const isStaff = session?.profile === "STAFF";

  return (
    <header className="site-header">
      <GlassNav>
        <Link href="/" className="brand" aria-label="MetroIsJustABus home">
          <BrandMark />
          <span className="brand__name">MetroIsJustABus</span>
        </Link>

        <div className="header-actions">
          <Link href="/tickets" className="btn btn--ghost">
            Tickets
          </Link>
          {session ? (
            <>
              <Link href={areaFor(session.profile)} className="btn btn--outline">
                {isStaff ? <ShieldIcon /> : <UserIcon />}
                {isStaff ? "Staff area" : "My account"}
              </Link>
              <SignOutButton />
            </>
          ) : (
            <>
              <Link href="/login" className="btn btn--ghost">
                Sign in
              </Link>
              <Link href="/register" className="btn btn--primary">
                Register
              </Link>
            </>
          )}
        </div>
      </GlassNav>
    </header>
  );
}
