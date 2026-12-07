// Server-side access to the backend services for the web application (spec 005, assumption O-02 / P-06).
// Pages and route handlers call services only from server code; the browser never talks to `core` directly.
// Feature 010 (web foundation) is expected to absorb or wrap this module.

import { cookies } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";

/** Name of the `HttpOnly` cookie that holds the access token (research.md P-06). */
export const SESSION_COOKIE = "metro_session";

/** Where the session route sends the browser when a service says the session is no longer valid. */
export const EXPIRED_SESSION_PATH = "/api/session/expired";

export type Profile = "PASSENGER" | "STAFF";

/** What the web reads from the token (contracts/access-token.md §1). */
export type Session = { accountId: string; profile: Profile; expiresAt: number };

/** Landing page of each profile after sign-in (plan.md P-12; FR-005). */
export function areaFor(profile: Profile): string {
  return profile === "STAFF" ? "/staff" : "/account";
}

/**
 * Reads the claims of a token kept in the session cookie. The signature is not checked here: the cookie is
 * `HttpOnly` and was set by this server from `core`'s answer, and every service verifies the token itself on
 * each call (FR-007). Returns `null` for a malformed or expired token.
 */
export function readSession(token: string | undefined, nowSeconds = Date.now() / 1000): Session | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as Record<string, unknown>;
    const { sub, profile, exp } = claims;
    if (typeof sub !== "string" || typeof exp !== "number") return null;
    if (profile !== "PASSENGER" && profile !== "STAFF") return null;
    if (exp <= nowSeconds) return null;
    return { accountId: sub, profile, expiresAt: exp };
  } catch {
    return null;
  }
}

/** The signed-in user of the current request, or `null`. For server components and server actions. */
export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  return readSession(store.get(SESSION_COOKIE)?.value);
}

/**
 * Whether the browser reached the site over HTTPS (013, 2026-12-07). Behind the gateway the request reaches Next.js
 * over plain HTTP, and the gateway says what the browser used in `X-Forwarded-Proto` (its first value, if a proxy
 * added more); a request that reaches Next.js over HTTPS itself counts too.
 */
export function isHttps(headers: Headers, url?: URL): boolean {
  const forwarded = headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  return forwarded === "https" || url?.protocol === "https:";
}

/** Cookie attributes for the session (P-06). `Secure` whenever the page is served over HTTPS. */
export function sessionCookieOptions(maxAgeSeconds: number, secure: boolean) {
  return { httpOnly: true, sameSite: "lax" as const, path: "/", secure, maxAge: maxAgeSeconds };
}

/** Error body every service returns (contracts/access-token.md §4). */
export type ApiError = {
  code: string;
  message: string;
  correlationId?: string;
  fieldErrors?: { field: string; message: string }[];
};

/** Result of a service call: the HTTP status and the parsed JSON body, if any. */
export type ServiceResponse<T> = { status: number; body: T | ApiError | undefined };

/** How long a call to a service may take before the page gives up (conventions.md: define timeouts). */
const SERVICE_TIMEOUT_MS = 5000;

/** Base address of `core`; set `CORE_API_URL` in each environment. Default: local development. */
export function coreBaseUrl(): string {
  return (process.env.CORE_API_URL ?? "http://localhost:8080").replace(/\/+$/, "");
}

/**
 * Calls `core` with a JSON body from server code. Throws only when the service cannot be reached or
 * does not answer in time; HTTP error statuses are returned to the caller to map to messages.
 */
export async function callCore<T>(
  path: string,
  init: { method: string; body?: unknown; token?: string },
): Promise<ServiceResponse<T>> {
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  const response = await fetch(`${coreBaseUrl()}${path}`, {
    method: init.method,
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    signal: AbortSignal.timeout(SERVICE_TIMEOUT_MS),
  });
  const text = await response.text();
  let body: T | ApiError | undefined;
  try {
    body = text ? (JSON.parse(text) as T | ApiError) : undefined;
  } catch {
    body = undefined;
  }
  return { status: response.status, body };
}

/**
 * Calls `core` as the signed-in user (`Authorization: Bearer`, P-06). Without a session, or when `core`
 * answers `401` (for example after the 8 hours of FR-011), the browser is sent through
 * `EXPIRED_SESSION_PATH`, which clears the cookie and asks the user to sign in again.
 */
export async function callCoreAsUser<T>(
  path: string,
  init: { method: string; body?: unknown },
): Promise<ServiceResponse<T>> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!readSession(token)) redirect(EXPIRED_SESSION_PATH);
  const response = await callCore<T>(path, { ...init, token });
  if (response.status === 401) redirect(EXPIRED_SESSION_PATH);
  return response;
}

/** `redirect()` works by throwing; callers that catch errors must let it reach Next.js. */
export function isNextRedirect(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
  );
}

/** Who is signed in, for greetings and the header: the profile, and the account's name when `core` answers. */
export type SignedInUser = { profile: Profile; name: string | null };

/**
 * The signed-in user of the current request, or `null`. The name comes from `GET /api/v1/accounts/me` (any
 * profile; the token carries no name), asked once per request (`cache`) and shared by the header and the page.
 * When `core` does not answer, the name is `null` and callers fall back to a generic label.
 */
export const signedInUser = cache(async (): Promise<SignedInUser | null> => {
  let token: string | undefined;
  try {
    token = (await cookies()).get(SESSION_COOKIE)?.value;
  } catch {
    return null; // Outside a request (for example a test without cookies).
  }
  const session = readSession(token);
  if (!session || !token) return null;
  try {
    const { status, body } = await callCore<{ name?: unknown }>("/api/v1/accounts/me", { method: "GET", token });
    if (status === 200 && body && "name" in body && typeof body.name === "string" && body.name.trim()) {
      return { profile: session.profile, name: body.name.trim() };
    }
  } catch {
    // core unavailable: greet without the name.
  }
  return { profile: session.profile, name: null };
});

/** The first word of a name, for the narrow header button. */
export function firstName(name: string): string {
  return name.split(/\s+/)[0];
}
