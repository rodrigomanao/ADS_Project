// T020 — sign-in, sign-out and expired session (FR-003, FR-005, FR-010, FR-011; spec 005 US2).
import { fireEvent, render, screen } from "@testing-library/react";
import { NextRequest } from "next/server";

const push = vi.fn();
const refresh = vi.fn();
const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT ${url}`);
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
  redirect: (url: string) => redirect(url),
}));

let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "metro_session" && cookieToken ? { name, value: cookieToken } : undefined,
  }),
}));

import LoginPage from "../app/login/page";
import LoginForm from "../app/login/LoginForm";
import SignOutButton from "../app/SignOutButton";
import { DELETE, POST } from "../app/api/session/route";
import { GET as expired } from "../app/api/session/expired/route";
import { callCoreAsUser } from "../lib/session";

/** An unsigned token with the claims of contracts/access-token.md; the web only reads the claims. */
function fakeToken(profile: "PASSENGER" | "STAFF"): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  return [
    encode({ alg: "RS256", typ: "JWT", kid: "metro-core-1" }),
    encode({ iss: "metro-core", aud: "metro", sub: "0b6f5c1e-0000-4000-8000-000000000001", profile, iat: now, exp: now + 28800 }),
    "signature",
  ].join(".");
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function loginRequest(email: string, password: string, extra: Record<string, string> = {}): NextRequest {
  return new NextRequest("http://localhost:3000/api/session", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...extra },
    body: JSON.stringify({ email, password }),
  });
}

function sessionCookie(response: Response): string | undefined {
  return response.headers.getSetCookie().find((cookie) => cookie.startsWith("metro_session="));
}

describe("Sign-in and session", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    push.mockReset();
    refresh.mockReset();
    redirect.mockClear();
    cookieToken = undefined;
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("signs a passenger in: HttpOnly cookie for 8 hours, token not given to the browser, passenger area", async () => {
    const token = fakeToken("PASSENGER");
    fetchMock.mockResolvedValue(
      jsonResponse(200, { accessToken: token, tokenType: "Bearer", expiresIn: 28800, profile: "PASSENGER" }),
    );

    const response = await POST(loginRequest("ana@example.test", "correct-horse-1"));

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/auth\/login$/);
    expect(JSON.parse(init.body as string)).toEqual({ email: "ana@example.test", password: "correct-horse-1" });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ profile: "PASSENGER", redirectTo: "/account" });
    expect(JSON.stringify(body)).not.toContain(token);
    const cookie = sessionCookie(response);
    expect(cookie).toContain(`metro_session=${token}`);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).toMatch(/Max-Age=28800/);
    expect(cookie).toMatch(/Path=\//);
  });

  // 013, 2026-12-07: behind the HTTPS gateway the request reaches Next.js over HTTP; the cookie is Secure anyway.
  it("marks the cookie Secure when the gateway says the browser used HTTPS, and not over plain HTTP", async () => {
    const answer = () => jsonResponse(200, { accessToken: fakeToken("PASSENGER"), tokenType: "Bearer", expiresIn: 28800, profile: "PASSENGER" });
    fetchMock.mockImplementation(async () => answer());

    const proxied = await POST(loginRequest("ana@example.test", "correct-horse-1", { "X-Forwarded-Proto": "https" }));
    expect(sessionCookie(proxied)).toMatch(/;\s*Secure/i);

    const plain = await POST(loginRequest("ana@example.test", "correct-horse-1", { "X-Forwarded-Proto": "http" }));
    expect(sessionCookie(plain)).not.toMatch(/;\s*Secure/i);
  });

  it("sends staff to the staff area", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, { accessToken: fakeToken("STAFF"), tokenType: "Bearer", expiresIn: 28800, profile: "STAFF" }),
    );

    const response = await POST(loginRequest("staff@metro.test", "staff-password"));

    expect(await response.json()).toEqual({ profile: "STAFF", redirectTo: "/staff" });
  });

  it("answers a wrong email or password with one generic message and no cookie", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(401, { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect.", correlationId: "c-3" }),
    );

    const response = await POST(loginRequest("nobody@example.test", "whatever-1"));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ message: "Email or password is incorrect." });
    expect(sessionCookie(response)).toBeUndefined();
  });

  it("the sign-in form goes to the area returned by the session route", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { profile: "STAFF", redirectTo: "/staff" }));
    render(<LoginForm />);

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "staff@metro.test" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "staff-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/staff"));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/session");
    expect(init.method).toBe("POST");
  });

  it("the sign-in form shows the generic message on a 401", async () => {
    fetchMock.mockResolvedValue(jsonResponse(401, { message: "Email or password is incorrect." }));
    render(<LoginForm />);

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ana@example.test" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrong-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Email or password is incorrect.");
    expect(push).not.toHaveBeenCalled();
  });

  it("signing out clears the session cookie and returns to the home page", async () => {
    const response = await DELETE();
    expect(response.status).toBe(204);
    expect(sessionCookie(response)).toMatch(/metro_session=;.*(Max-Age=0|Expires=Thu, 01 Jan 1970)/i);

    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    render(<SignOutButton />);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/session");
    expect(init.method).toBe("DELETE");
  });

  it("an expired session (401 from a service) clears the session and asks to sign in again", async () => {
    cookieToken = fakeToken("PASSENGER");
    fetchMock.mockResolvedValue(
      jsonResponse(401, { code: "UNAUTHENTICATED", message: "Sign in again.", correlationId: "c-4" }),
    );

    await expect(callCoreAsUser("/api/v1/accounts/me", { method: "GET" })).rejects.toThrow(/NEXT_REDIRECT/);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(new Headers(init.headers).get("Authorization")).toBe(`Bearer ${cookieToken}`);
    expect(redirect).toHaveBeenCalledWith("/api/session/expired");

    const response = await expired();
    expect(response.status).toBe(307);
    // Relative on purpose: in the container the server sees itself as http://0.0.0.0:3000, which no browser opens.
    expect(response.headers.get("Location")).toBe("/login?expired=1");
    expect(sessionCookie(response)).toMatch(/metro_session=;/);

    render(await LoginPage({ searchParams: Promise.resolve({ expired: "1" }) }));
    expect(screen.getByRole("status")).toHaveTextContent(/please sign in again/i);
  });
});
