// T024 — route guard by profile (FR-005, FR-006; plan.md P-12).
import { NextRequest } from "next/server";
import { config, proxy } from "../proxy";

function fakeToken(profile: "PASSENGER" | "STAFF", expiresInSeconds = 28800): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  return [
    encode({ alg: "RS256", typ: "JWT", kid: "metro-core-1" }),
    encode({ iss: "metro-core", aud: "metro", sub: "0b6f5c1e-0000-4000-8000-000000000001", profile, iat: now, exp: now + expiresInSeconds }),
    "signature",
  ].join(".");
}

function open(path: string, token?: string): NextRequest {
  const headers = token ? { cookie: `metro_session=${token}` } : undefined;
  return new NextRequest(`http://localhost:3000${path}`, { headers });
}

/** Where the response sends the browser, or `null` when the page is rendered. */
function redirectedTo(response: Response): string | null {
  const location = response.headers.get("Location");
  if (!location) return null;
  const url = new URL(location);
  return url.pathname + url.search;
}

/** `NextResponse.next()` marks the response with this header: the request goes on to the page. */
function rendersPage(response: Response): boolean {
  return response.headers.get("x-middleware-next") === "1";
}

describe("Route guard (proxy.ts)", () => {
  it("guards the passenger and staff areas", () => {
    expect(config.matcher).toEqual(expect.arrayContaining(["/account/:path*", "/staff/:path*"]));
  });

  it("redirects a passenger who opens a staff address, and the staff page is not rendered", () => {
    const response = proxy(open("/staff", fakeToken("PASSENGER")));

    expect(rendersPage(response)).toBe(false);
    expect(redirectedTo(response)).toBe("/account");
  });

  it("lets staff open the staff area and a passenger open the passenger area", () => {
    expect(rendersPage(proxy(open("/staff", fakeToken("STAFF"))))).toBe(true);
    expect(rendersPage(proxy(open("/account", fakeToken("PASSENGER"))))).toBe(true);
  });

  it("sends staff who open the passenger area to the staff area", () => {
    const response = proxy(open("/account", fakeToken("STAFF")));

    expect(rendersPage(response)).toBe(false);
    expect(redirectedTo(response)).toBe("/staff");
  });

  it("sends a visitor who is not signed in (or has signed out) to the sign-in page", () => {
    for (const path of ["/account", "/staff"]) {
      const response = proxy(open(path));
      expect(rendersPage(response)).toBe(false);
      expect(redirectedTo(response)).toBe("/login");
    }
  });

  it("treats an expired session as signed out and clears it", () => {
    const response = proxy(open("/account", fakeToken("PASSENGER", -60)));

    expect(rendersPage(response)).toBe(false);
    expect(redirectedTo(response)).toBe("/api/session/expired");
  });

  // 004 quickstart, scenario 10: a redirected POST reaches a route that only has GET, and the form gets no answer.
  describe("a form saved after the session ended", () => {
    const save = (path: string, token?: string, headers: Record<string, string> = { "next-action": "00aa" }, method = "POST") =>
      proxy(
        new NextRequest(`http://localhost:3000${path}`, {
          method,
          headers: { ...headers, ...(token ? { cookie: `metro_session=${token}` } : {}) },
        }),
      );

    it.each([
      ["no session", undefined],
      ["a session that cannot be read", "x.y.z"],
      ["an expired session", fakeToken("STAFF", -60)],
    ])("reaches its action, which asks to sign in again: %s", (_case, token) => {
      expect(rendersPage(save("/staff/disruptions", token))).toBe(true);
      expect(rendersPage(save("/account", token))).toBe(true);
    });

    it("still renders no page: only the request of an action passes", () => {
      for (const token of [undefined, "x.y.z"]) {
        expect(rendersPage(save("/staff", token, {}))).toBe(false);
        expect(rendersPage(save("/staff", token, { "next-action": "00aa" }, "GET"))).toBe(false);
      }
    });

    it("keeps the rule of the profile", () => {
      expect(redirectedTo(save("/staff/disruptions", fakeToken("PASSENGER")))).toBe("/account");
      expect(redirectedTo(save("/account", fakeToken("STAFF")))).toBe("/staff");
    });
  });
});
