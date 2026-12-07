// Session route handlers (spec 005 T021; research.md P-06): sign in, current user, sign out.
// The access token stays in an HttpOnly cookie; the browser only learns the profile and where to go.
import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE,
  areaFor,
  isHttps,
  callCore,
  readSession,
  sessionCookieOptions,
  type ApiError,
  type Profile,
} from "../../../lib/session";

type LoginResponse = { accessToken: string; tokenType: string; expiresIn: number; profile: Profile };

const INVALID_CREDENTIALS = "Email or password is incorrect.";
const UNAVAILABLE = "Sign-in is not available right now. Please try again.";

/** Sign in: forwards email and password to `core` (`POST /api/v1/auth/login`) and keeps the token. */
export async function POST(request: NextRequest) {
  let email = "";
  let password = "";
  try {
    const body = (await request.json()) as { email?: unknown; password?: unknown };
    email = typeof body.email === "string" ? body.email : "";
    password = typeof body.password === "string" ? body.password : "";
  } catch {
    return NextResponse.json({ message: INVALID_CREDENTIALS }, { status: 400 });
  }

  let status: number;
  let body: LoginResponse | ApiError | undefined;
  try {
    ({ status, body } = await callCore<LoginResponse>("/api/v1/auth/login", {
      method: "POST",
      body: { email, password },
    }));
  } catch {
    return NextResponse.json({ message: UNAVAILABLE }, { status: 503 });
  }

  if (status === 200 && body && "accessToken" in body && readSession(body.accessToken)) {
    const response = NextResponse.json({ profile: body.profile, redirectTo: areaFor(body.profile) });
    const secure = isHttps(request.headers, request.nextUrl);
    response.cookies.set(SESSION_COOKIE, body.accessToken, sessionCookieOptions(body.expiresIn, secure));
    return response;
  }
  if (status === 400 || status === 401) {
    // Same message for an unknown email and a wrong password (FR-003).
    return NextResponse.json({ message: INVALID_CREDENTIALS }, { status: 401 });
  }
  return NextResponse.json({ message: UNAVAILABLE }, { status: 503 });
}

/** Current user: whether someone is signed in, and with which profile. */
export async function GET(request: NextRequest) {
  const session = readSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return NextResponse.json({ signedIn: false });
  return NextResponse.json({ signedIn: true, profile: session.profile, area: areaFor(session.profile) });
}

/** Sign out: removes the cookie from this browser (FR-010). */
export async function DELETE() {
  const response = new NextResponse(null, { status: 204 });
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
