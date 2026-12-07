// Route guard by profile (spec 005 T024; FR-005, FR-006; plan.md P-12). Next.js 16 name of middleware.ts.
// Runs before the page is rendered. It reads the profile from the session cookie without checking the
// signature (decision of the feature owner, 2026-11-28): this only decides which pages are shown; every
// service still verifies the token on each call (FR-007), so a forged cookie gives access to no data.
// Owned by feature 010 (web foundation) since 2026-12-04 (010 spec D-2; answers 005's assumption O-02).
import { NextResponse, type NextRequest } from "next/server";
import { EXPIRED_SESSION_PATH, SESSION_COOKIE, areaFor, readSession, type Profile } from "./lib/session";

/** Which profile each protected area belongs to. */
const AREAS: { prefix: string; profile: Profile }[] = [
  { prefix: "/account", profile: "PASSENGER" },
  { prefix: "/staff", profile: "STAFF" },
];

function inArea(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const area = AREAS.find(({ prefix }) => inArea(pathname, prefix));
  if (!area) return NextResponse.next();

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = readSession(token);
  if (!session) {
    // The request of a form (server action) is not redirected here: the redirect would repeat the POST, and the form
    // would get no answer. The action itself finds no session and asks to sign in again; services refuse it anyway.
    if (request.method === "POST" && request.headers.has("next-action")) return NextResponse.next();
    // A cookie that is no longer valid is cleared on the way to the sign-in page.
    const target = token ? EXPIRED_SESSION_PATH : "/login";
    return NextResponse.redirect(new URL(target, request.url));
  }
  if (session.profile !== area.profile) {
    return NextResponse.redirect(new URL(areaFor(session.profile), request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/account/:path*", "/staff/:path*"],
};
