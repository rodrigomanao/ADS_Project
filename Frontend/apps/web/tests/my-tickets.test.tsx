// Feature 006 T016: the passenger's own tickets (FR-009, FR-010, FR-017).
import { render, screen, within } from "@testing-library/react";
import { listOwnTickets, type Ticket } from "../lib/tickets-api";

let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "metro_session" && cookieToken ? { name, value: cookieToken } : undefined),
  }),
}));
const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT ${url}`);
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  redirect: (url: string) => redirect(url),
}));
vi.mock("../lib/tickets-api", async (original) => ({
  ...(await original<typeof import("../lib/tickets-api")>()),
  listOwnTickets: vi.fn(),
}));

import AccountPage from "../app/account/page";
import MyTicketsPage from "../app/account/tickets/page";

function token(): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  return [encode({ alg: "RS256" }), encode({ sub: "a", profile: "PASSENGER", iat: now, exp: now + 3600 }), "sig"].join(".");
}

const single: Ticket = {
  id: "t-1",
  ticketType: "SINGLE",
  name: "Single ticket",
  conditions: "One journey.",
  status: "ACTIVE",
  pricePaidCents: 150,
  purchasedAt: "2026-12-02T10:00:00Z",
  expiresAt: "2027-01-01T10:00:00Z",
};
const pass: Ticket = {
  ...single,
  id: "t-2",
  ticketType: "PASS_24H",
  name: "24-hour pass",
  conditions: "Unlimited journeys.",
  pricePaidCents: 450,
  expiresAt: null,
};

const own = vi.mocked(listOwnTickets);

describe("My tickets page", () => {
  beforeEach(() => {
    cookieToken = token();
    redirect.mockClear();
    own.mockReset().mockResolvedValue({ kind: "success", data: [single] });
  });

  it("shows every field of a ticket, with times of Portugal", async () => {
    render(await MyTicketsPage());

    expect(own).toHaveBeenCalledWith(cookieToken);
    const ticket = within(screen.getByRole("article", { name: "Single ticket" }));
    expect(ticket.getByText("Active")).toBeInTheDocument();
    expect(ticket.getByText("1.50 €")).toBeInTheDocument();
    expect(ticket.getByText("One journey.")).toBeInTheDocument();
    expect(ticket.getByText("2 Dec 2026, 10:00")).toBeInTheDocument();
    expect(ticket.getByText("1 Jan 2027, 10:00")).toBeInTheDocument();
  });

  it("uses summer time when it applies", async () => {
    own.mockResolvedValue({ kind: "success", data: [{ ...single, purchasedAt: "2026-07-01T10:00:00Z" }] });
    render(await MyTicketsPage());

    expect(screen.getByText("1 Jul 2026, 11:00")).toBeInTheDocument();
  });

  it("shows no expiry for a pass that was never validated", async () => {
    own.mockResolvedValue({ kind: "success", data: [pass] });
    render(await MyTicketsPage());

    expect(screen.getByRole("article", { name: "24-hour pass" })).toBeInTheDocument();
    expect(screen.queryByText("Expires")).not.toBeInTheDocument();
  });

  it("keeps the order it receives and names every state", async () => {
    own.mockResolvedValue({
      kind: "success",
      data: [pass, { ...single, id: "t-3", status: "USED" }, { ...single, id: "t-4", status: "EXPIRED" }],
    });
    render(await MyTicketsPage());

    const list = screen.getAllByRole("article");
    expect(list.map((item) => within(item).getByText(/^(Active|Used|Expired)$/).textContent)).toEqual([
      "Active",
      "Used",
      "Expired",
    ]);
  });

  it("leads to the purchase page when there are no tickets", async () => {
    own.mockResolvedValue({ kind: "success", data: [] });
    render(await MyTicketsPage());

    expect(screen.getByRole("status")).toHaveTextContent(/no tickets yet/i);
    expect(screen.getByRole("link", { name: /buy a ticket/i })).toHaveAttribute("href", "/tickets");
  });

  it.each([["unavailable"], ["forbidden"]] as const)("says the tickets could not be shown when %s", async (kind) => {
    own.mockResolvedValue({ kind });
    render(await MyTicketsPage());

    expect(screen.getByRole("alert")).toHaveTextContent(/temporarily unavailable/i);
  });

  it("goes through the expired-session route on a 401", async () => {
    own.mockResolvedValue({ kind: "unauthenticated" });

    await expect(MyTicketsPage()).rejects.toThrow("NEXT_REDIRECT /api/session/expired");
  });

  it("goes through the expired-session route without a valid session, without calling ticketing", async () => {
    cookieToken = undefined;

    await expect(MyTicketsPage()).rejects.toThrow("NEXT_REDIRECT /api/session/expired");
    expect(own).not.toHaveBeenCalled();
  });

  it("shows the three newest tickets beside the profile, with a way to all of them", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("core is down")));
    own.mockResolvedValue({
      kind: "success",
      data: [single, { ...single, id: "t-2" }, pass, { ...single, id: "t-9", status: "USED" }],
    });
    render(await AccountPage());
    vi.unstubAllGlobals();

    const panel = within(screen.getByRole("region", { name: "My tickets" }));
    expect(panel.getAllByRole("listitem")).toHaveLength(3);
    expect(panel.getByText("3 active")).toBeInTheDocument();
    expect(panel.getByRole("link", { name: /see all my tickets/i })).toHaveAttribute("href", "/account/tickets");
    expect(panel.getByRole("link", { name: /buy tickets/i })).toHaveAttribute("href", "/tickets");
  });

  it("is linked from the profile page", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("core is down")));
    render(await AccountPage());
    vi.unstubAllGlobals();

    expect(screen.getByRole("link", { name: /my tickets/i })).toHaveAttribute("href", "/account/tickets");
  });
});
