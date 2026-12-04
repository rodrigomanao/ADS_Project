import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NotificationBell } from "../app/ui/NotificationBell";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "metro_session" && cookieToken ? { value: cookieToken } : undefined) }),
}));
vi.mock("../lib/notifications-api", async (original) => ({
  ...(await original<typeof import("../lib/notifications-api")>()),
  countUnread: vi.fn(),
}));
import { countUnread } from "../lib/notifications-api";

function token(profile: "PASSENGER" | "STAFF"): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  return [encode({ alg: "RS256" }), encode({ sub: "a", profile, iat: now, exp: now + 3600 }), "sig"].join(".");
}

const answer = (unread: number | null) =>
  new Response(JSON.stringify({ unread }), { status: 200, headers: { "Content-Type": "application/json" } });

afterEach(() => {
  cookieToken = undefined;
  vi.unstubAllGlobals();
  vi.mocked(countUnread).mockReset();
});

// 2026-12-04, @rodrigomanao: a bell with the unread number in the header, as on a phone's app icon.
describe("notification bell", () => {
  it("shows the unread number on the bell and names it for screen readers", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer(3)));
    render(<NotificationBell />);
    const bell = await screen.findByRole("link", { name: "Notifications, 3 unread" });
    expect(bell).toHaveAttribute("href", "/account/notifications");
    expect(bell).toHaveTextContent("3");
  });

  it("shows 99+ above 99 and no badge when there is nothing unread or the number is not known", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer(250)));
    const { unmount } = render(<NotificationBell />);
    expect(await screen.findByRole("link", { name: "Notifications, 250 unread" })).toHaveTextContent("99+");
    unmount();

    for (const value of [0, null]) {
      vi.stubGlobal("fetch", vi.fn(async () => answer(value)));
      const view = render(<NotificationBell />);
      await waitFor(() => expect(fetch).toHaveBeenCalled());
      expect(screen.getByRole("link", { name: "Notifications" })).toHaveTextContent("");
      view.unmount();
    }
  });
});

describe("GET /api/notifications/unread", () => {
  it("answers a passenger's number, nothing for staff or visitors, and null when notification does not answer", async () => {
    const { GET } = await import("../app/api/notifications/unread/route");

    expect((await GET()).status).toBe(401);
    cookieToken = token("STAFF");
    expect((await GET()).status).toBe(401);

    cookieToken = token("PASSENGER");
    vi.mocked(countUnread).mockResolvedValue({ kind: "success", data: { unread: 4 } });
    expect(await (await GET()).json()).toEqual({ unread: 4 });

    vi.mocked(countUnread).mockResolvedValue({ kind: "unavailable" });
    const down = await GET();
    expect(down.status).toBe(200);
    expect(await down.json()).toEqual({ unread: null });
  });
});
