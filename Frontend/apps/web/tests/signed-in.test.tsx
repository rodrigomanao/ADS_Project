// Signed-in experience (request of 2026-12-02): the header names the user and has no sign-out; the home page greets
// instead of offering sign-up and sign-in; signing out is in the user's own area.
import { render, screen } from "@testing-library/react";

let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "metro_session" && cookieToken ? { name, value: cookieToken } : undefined),
  }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), redirect: vi.fn(), usePathname: () => "/" }));
vi.mock("../lib/core-api", async (original) => ({
  ...(await original<typeof import("../lib/core-api")>()),
  getLines: vi.fn(async () => ({ kind: "unavailable" })),
}));
vi.mock("../lib/tickets-api", async (original) => ({
  ...(await original<typeof import("../lib/tickets-api")>()),
  listOwnTickets: vi.fn(async () => ({ kind: "success", data: [] })),
}));

import AccountPage from "../app/account/page";
import HomePage from "../app/page";
import SiteHeader from "../app/ui/SiteHeader";

function token(profile: "PASSENGER" | "STAFF"): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  return [encode({ alg: "RS256" }), encode({ sub: "a", profile, iat: now, exp: now + 3600 }), "sig"].join(".");
}

const me = (name: string) =>
  new Response(JSON.stringify({ id: "a", name, email: "ana@example.test", profile: "PASSENGER", createdAt: "2026-12-01" }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

afterEach(() => {
  cookieToken = undefined;
  vi.unstubAllGlobals();
});

describe("signed in", () => {
  it("names the passenger in the header and leaves signing out to the account", async () => {
    cookieToken = token("PASSENGER");
    vi.stubGlobal("fetch", vi.fn(async () => me("Ana Maria Silva")));

    render(await SiteHeader());

    const link = screen.getByRole("link", { name: "My account (Ana Maria Silva)" });
    expect(link).toHaveAttribute("href", "/account");
    expect(link).toHaveTextContent("Ana");
    expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Sign in" })).not.toBeInTheDocument();
  });

  // 2026-12-04, @rodrigomanao: a bell in the header leads a passenger to the notifications.
  it("shows a passenger the bell to the notifications, and staff no bell", async () => {
    cookieToken = token("PASSENGER");
    vi.stubGlobal("fetch", vi.fn(async () => me("Ana Silva")));
    const { unmount } = render(await SiteHeader());
    expect(screen.getByRole("link", { name: "Notifications" })).toHaveAttribute("href", "/account/notifications");
    unmount();

    cookieToken = token("STAFF");
    render(await SiteHeader());
    expect(screen.queryByRole("link", { name: /^Notifications/ })).not.toBeInTheDocument();
  });

  it("falls back to the area's name when core does not answer", async () => {
    cookieToken = token("STAFF");
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("core is down"))));

    render(await SiteHeader());

    expect(screen.getByRole("link", { name: "Staff area" })).toHaveAttribute("href", "/staff");
  });

  it("greets on the home page instead of offering sign-up and sign-in", async () => {
    cookieToken = token("PASSENGER");
    vi.stubGlobal("fetch", vi.fn(async () => me("Ana Silva")));

    render(await HomePage());

    expect(screen.getByText("Hello, Ana Silva.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /create a passenger account/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^sign in$/i })).not.toBeInTheDocument();
  });

  it("offers sign-up and sign-in to visitors", async () => {
    render(await HomePage());

    expect(screen.getByRole("link", { name: /create a passenger account/i })).toHaveAttribute("href", "/register");
    expect(screen.getByRole("link", { name: /^sign in$/i })).toHaveAttribute("href", "/login");
  });

  // 2026-12-05, @rodrigomanao: right after registering, the account says the passenger is signed in, once.
  it("welcomes a passenger who has just registered, and only then", async () => {
    cookieToken = token("PASSENGER");
    vi.stubGlobal("fetch", vi.fn(async () => me("Ana Silva")));
    const { unmount } = render(await AccountPage({ searchParams: Promise.resolve({ welcome: "1" }) }));
    expect(screen.getByText(/Your account is ready and you are signed in/)).toBeInTheDocument();
    unmount();

    render(await AccountPage({ searchParams: Promise.resolve({}) }));
    expect(screen.queryByText(/Your account is ready/)).toBeNull();
  });

  it("puts sign-out on the account page", async () => {
    cookieToken = token("PASSENGER");
    vi.stubGlobal("fetch", vi.fn(async () => me("Ana Silva")));

    render(await AccountPage());

    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    expect(screen.getByText("Signed in as ana@example.test")).toBeInTheDocument();
  });
});
