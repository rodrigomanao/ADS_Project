import Link from "next/link";
import { areaFor, firstName, signedInUser } from "../../lib/session";
import BrandMark from "./BrandMark";
import GlassNav from "./GlassNav";
import { ShieldIcon, UserIcon } from "./icons";
import { NotificationBell } from "./NotificationBell";

/**
 * Header shared by every page: a floating frosted-glass bar, with the public tickets page (feature 006). Visitors
 * see "Sign in" and "Register". Once signed in, the header shows one button to the profile's area, named with the
 * user's first name (staff: to the staff area; passenger: to the account), and a passenger also sees a bell with the
 * number of unread notifications (009). Signing out is done from that area. The
 * session is read from the cookie only to choose the links; access is still enforced by `proxy.ts` and the services.
 */
export default async function SiteHeader() {
  const user = await signedInUser();
  const isStaff = user?.profile === "STAFF";
  const area = isStaff ? "Staff area" : "My account";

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
          {user && !isStaff && <NotificationBell />}
          {user ? (
            <Link
              href={areaFor(user.profile)}
              className="btn btn--outline header-user"
              aria-label={user.name ? `${area} (${user.name})` : area}
            >
              {isStaff ? <ShieldIcon /> : <UserIcon />}
              <span className="header-user__name">{user.name ? firstName(user.name) : area}</span>
            </Link>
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
