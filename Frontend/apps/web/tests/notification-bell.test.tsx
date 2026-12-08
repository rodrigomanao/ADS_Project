import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NotificationBell, UNREAD_CHANGED } from "../app/ui/NotificationBell";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "metro_session" && cookieToken ? { value: cookieToken } : undefined) }),
}));
vi.mock("../lib/notifications-api", async (original) => ({
  ...(await original<typeof import("../lib/notifications-api")>()),
  countUnread: vi.fn(),
  listNotifications: vi.fn(),
}));
import { countUnread, listNotifications } from "../lib/notifications-api";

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
  vi.mocked(listNotifications).mockReset();
  localStorage.clear();
  sessionStorage.clear();
});

const ROUTE = "http://localhost/api/notifications/unread";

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

  it("asks again at once when the inbox marks some as read (found on dev, 2026-12-08)", async () => {
    let unread = 2;
    vi.stubGlobal("fetch", vi.fn(async () => answer(unread)));
    render(<NotificationBell />);
    await screen.findByRole("link", { name: "Notifications, 2 unread" });

    unread = 0;
    await act(async () => {
      window.dispatchEvent(new Event(UNREAD_CHANGED));
    });
    expect(await screen.findByRole("link", { name: "Notifications" })).toHaveTextContent("");
  });
});

describe("GET /api/notifications/unread", () => {
  it("answers a passenger's number, nothing for staff or visitors, and null when notification does not answer", async () => {
    const { GET } = await import("../app/api/notifications/unread/route");

    expect((await GET(new Request(ROUTE))).status).toBe(401);
    cookieToken = token("STAFF");
    expect((await GET(new Request(ROUTE))).status).toBe(401);

    cookieToken = token("PASSENGER");
    vi.mocked(countUnread).mockResolvedValue({ kind: "success", data: { unread: 4 } });
    const counted = await (await GET(new Request(ROUTE))).json();
    expect(counted).toMatchObject({ unread: 4 });
    expect(typeof counted.session).toBe("string");
    expect(counted.latest).toBeUndefined();

    vi.mocked(listNotifications).mockResolvedValue({
      kind: "success",
      data: {
        more: false,
        notifications: [
          { id: 7, changeId: "c", because: [], receivedAt: "2026-12-04T10:00:00Z", read: false, type: "DELAY", scope: "LINE", line: { id: "line-2", name: "Coimbra-B – Serpins" }, stops: [], periodStart: "2026-12-04T10:00:00Z", periodEnd: "2026-12-04T11:00:00Z", delayMinutes: 5 },
          { id: 6, changeId: "d", because: [], receivedAt: "2026-12-04T09:00:00Z", read: true, type: "OTHER" },
        ],
      },
    });
    const latest = await (await GET(new Request(`${ROUTE}?latest=1`))).json();
    expect(latest.latest).toEqual([{ id: 7, title: "Delay", detail: "Line Coimbra-B – Serpins: 5 min late" }]);

    vi.mocked(countUnread).mockResolvedValue({ kind: "unavailable" });
    const down = await GET(new Request(ROUTE));
    expect(down.status).toBe(200);
    expect(await down.json()).toMatchObject({ unread: null });
  });
});

// 2026-12-04, @rodrigomanao: a toast after signing in and when a new notification arrives, never on other pages.
describe("notification toast", () => {
  const delay = { id: 9, title: "Delay", detail: "Line Coimbra-B – Serpins: 5 min late" };
  const server = (count: () => number, session = "1000") =>
    vi.fn(async (url: string) => {
      const latest = url.includes("latest=1");
      return new Response(JSON.stringify({ unread: count(), session, ...(latest && { latest: [delay] }) }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

  it("names the unread notifications once after signing in, not again in the same sign-in", async () => {
    vi.stubGlobal("fetch", server(() => 1));
    const first = render(<NotificationBell />);
    const toast = await screen.findByRole("status", { name: "You have 1 unread notification" });
    expect(toast).toHaveTextContent("Delay · Line Coimbra-B – Serpins: 5 min late");
    expect(screen.getByRole("link", { name: "See all" })).toHaveAttribute("href", "/account/notifications");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("status")).toBeNull();
    first.unmount();

    // Another page or a reload in the same sign-in: no toast.
    vi.stubGlobal("fetch", server(() => 1));
    render(<NotificationBell />);
    await screen.findByRole("link", { name: "Notifications, 1 unread" });
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows a toast when a new notification arrives, and none when the number stays", async () => {
    localStorage.setItem("metro:toast-session", "1000");
    let count = 1;
    vi.stubGlobal("fetch", server(() => count));
    render(<NotificationBell />);
    await screen.findByRole("link", { name: "Notifications, 1 unread" });
    expect(screen.queryByRole("status")).toBeNull();

    count = 2;
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(await screen.findByRole("status", { name: "New notification" })).toHaveTextContent("5 min late");
  });
});
