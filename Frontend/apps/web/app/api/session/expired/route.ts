// The session is no longer accepted by a service (FR-011, spec edge case "session has expired"):
// clear the cookie and send the user to sign in again.
import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "../../../../lib/session";

export async function GET() {
  // A relative address, which NextResponse.redirect does not accept: behind the container and the gateway the
  // request's own address is http://0.0.0.0:3000, which the browser cannot open.
  const response = new NextResponse(null, { status: 307, headers: { Location: "/login?expired=1" } });
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
