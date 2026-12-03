// Feature 006 T012: the purchase page (FR-002, FR-003, FR-005 to FR-008, FR-017; P-09).
import { fireEvent, render, screen, within } from "@testing-library/react";
import { buyTicket, listTypesOnSale, type TicketTypeOnSale } from "../lib/tickets-api";

const ACCOUNT = "0b6f5c1e-0000-4000-8000-000000000001";
let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "metro_session" && cookieToken ? { name, value: cookieToken } : undefined),
  }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), redirect: vi.fn() }));
vi.mock("../lib/tickets-api", async (original) => ({
  ...(await original<typeof import("../lib/tickets-api")>()),
  listTypesOnSale: vi.fn(),
  buyTicket: vi.fn(),
}));

import TicketsPage from "../app/tickets/page";
import SiteHeader from "../app/ui/SiteHeader";

function token(profile: "PASSENGER" | "STAFF", sub = ACCOUNT): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  return [encode({ alg: "RS256" }), encode({ sub, profile, iat: now, exp: now + 3600 }), "sig"].join(".");
}

const single: TicketTypeOnSale = {
  code: "SINGLE",
  name: "Single ticket",
  priceCents: 150,
  conditions: "One journey. No transfers.",
  validity: "THIRTY_DAYS_FROM_PURCHASE",
  permittedTrips: "ONE",
};
const pass: TicketTypeOnSale = {
  code: "PASS_24H",
  name: "24-hour pass",
  priceCents: 450,
  conditions: "Unlimited journeys.",
  validity: "TWENTY_FOUR_HOURS_FROM_FIRST_VALIDATION",
  permittedTrips: "UNLIMITED",
};
const ticket = {
  id: "t-1",
  ticketType: "SINGLE" as const,
  name: "Single ticket",
  conditions: "One journey. No transfers.",
  status: "ACTIVE" as const,
  pricePaidCents: 150,
  purchasedAt: "2026-12-02T10:00:00Z",
  expiresAt: "2027-01-01T10:00:00Z",
};

const types = vi.mocked(listTypesOnSale);
const buy = vi.mocked(buyTicket);

async function open(session?: string) {
  cookieToken = session;
  return render(await TicketsPage());
}

function card(name: string) {
  return within(screen.getByRole("article", { name }));
}

/** The requests sent to `ticketing` so far. */
function sent() {
  return buy.mock.calls.map(([, request]) => request);
}

describe("Tickets page", () => {
  beforeEach(() => {
    types.mockReset().mockResolvedValue({ kind: "success", data: [single, pass] });
    buy.mockReset().mockResolvedValue({ kind: "success", data: ticket });
    window.sessionStorage.clear();
  });

  it("shows every type on sale with price, validity, trips and conditions, and a sign-in link to visitors", async () => {
    await open();

    const first = card("Single ticket");
    expect(first.getByText("1.50 €")).toBeInTheDocument();
    expect(first.getByText("30 days from purchase")).toBeInTheDocument();
    expect(first.getByText("One journey")).toBeInTheDocument();
    expect(first.getByText("One journey. No transfers.")).toBeInTheDocument();
    const second = card("24-hour pass");
    expect(second.getByText("4.50 €")).toBeInTheDocument();
    expect(second.getByText("24 hours from the first validation")).toBeInTheDocument();
    expect(second.getByText("Unlimited journeys")).toBeInTheDocument();
    expect(first.getByRole("link", { name: /sign in/i })).toHaveAttribute("href", "/login");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("offers staff no purchase", async () => {
    await open(token("STAFF"));

    expect(card("Single ticket").getByText(/only passengers/i)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("says when no type is on sale", async () => {
    types.mockResolvedValue({ kind: "success", data: [] });
    await open(token("PASSENGER"));

    expect(screen.getByRole("status")).toHaveTextContent(/no tickets are on sale/i);
  });

  it("says when ticketing is unavailable", async () => {
    types.mockResolvedValue({ kind: "unavailable" });
    await open(token("PASSENGER"));

    expect(screen.getByRole("alert")).toHaveTextContent(/temporarily unavailable/i);
  });

  it("buys with the key and price shown, confirms, and uses a new key for the next purchase", async () => {
    await open(token("PASSENGER"));

    fireEvent.click(card("Single ticket").getByRole("button", { name: "Buy for 1.50 €" }));

    expect(await screen.findByRole("status")).toHaveTextContent(/purchase confirmed/i);
    expect(card("Single ticket").getByRole("link", { name: /my tickets/i })).toHaveAttribute("href", "/account/tickets");
    expect(buy.mock.calls[0][0]).toBe(cookieToken);
    expect(sent()[0]).toEqual({
      purchaseRequestId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      ticketType: "SINGLE",
      priceCents: 150,
    });
    expect(window.sessionStorage).toHaveLength(0);

    fireEvent.click(card("Single ticket").getByRole("button", { name: "Buy for 1.50 €" }));
    await vi.waitFor(() => expect(buy).toHaveBeenCalledTimes(2));
    expect(sent()[1].purchaseRequestId).not.toBe(sent()[0].purchaseRequestId);
  });

  it("keeps the same key when the answer is lost, and leads to my tickets", async () => {
    buy.mockResolvedValueOnce({ kind: "unavailable" });
    await open(token("PASSENGER"));

    fireEvent.click(card("Single ticket").getByRole("button", { name: "Buy for 1.50 €" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/do not know whether/i);
    expect(card("Single ticket").getByRole("link", { name: /my tickets/i })).toHaveAttribute("href", "/account/tickets");
    expect(card("Single ticket").queryByRole("button", { name: /^Buy/ })).not.toBeInTheDocument();

    fireEvent.click(card("Single ticket").getByRole("button", { name: "Finish this purchase" }));
    expect(await screen.findByRole("status")).toHaveTextContent(/purchase confirmed/i);
    expect(sent()[1]).toEqual(sent()[0]);
    expect(window.sessionStorage).toHaveLength(0);
  });

  it("stores the request before sending it", async () => {
    let stored = 0;
    buy.mockImplementationOnce(async () => {
      stored = window.sessionStorage.length;
      return { kind: "success", data: ticket };
    });
    await open(token("PASSENGER"));

    fireEvent.click(card("Single ticket").getByRole("button", { name: "Buy for 1.50 €" }));

    await screen.findByRole("status");
    expect(stored).toBe(1);
  });

  it("repeats the stored request after a reload, with the same key and price, even if the price changed", async () => {
    buy.mockResolvedValueOnce({ kind: "unavailable" });
    const page = await open(token("PASSENGER"));
    fireEvent.click(card("Single ticket").getByRole("button", { name: "Buy for 1.50 €" }));
    await screen.findByRole("alert");
    page.unmount();

    types.mockResolvedValue({ kind: "success", data: [{ ...single, priceCents: 200 }, pass] });
    await open(token("PASSENGER"));

    expect(card("Single ticket").queryByRole("button", { name: /^Buy/ })).not.toBeInTheDocument();
    fireEvent.click(card("Single ticket").getByRole("button", { name: "Finish this purchase" }));
    await screen.findByRole("status");
    expect(sent()[1]).toEqual(sent()[0]);
  });

  it("discards a request stored by another account", async () => {
    buy.mockResolvedValueOnce({ kind: "unavailable" });
    const page = await open(token("PASSENGER"));
    fireEvent.click(card("Single ticket").getByRole("button", { name: "Buy for 1.50 €" }));
    await screen.findByRole("alert");
    page.unmount();

    await open(token("PASSENGER", "0b6f5c1e-0000-4000-8000-000000000002"));

    expect(card("Single ticket").getByRole("button", { name: "Buy for 1.50 €" })).toBeInTheDocument();
    expect(window.sessionStorage).toHaveLength(0);
  });

  it("shows a changed price and buys only after a new confirmation", async () => {
    buy.mockResolvedValueOnce({ kind: "refused", code: "PRICE_CHANGED" });
    await open(token("PASSENGER"));
    types.mockResolvedValue({ kind: "success", data: [{ ...single, priceCents: 200 }, pass] });

    fireEvent.click(card("Single ticket").getByRole("button", { name: "Buy for 1.50 €" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/price has changed/i);
    expect(buy).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage).toHaveLength(0);

    fireEvent.click(card("Single ticket").getByRole("button", { name: "Buy for 2.00 €" }));
    await screen.findByRole("status");
    expect(sent()[1].priceCents).toBe(200);
  });

  it("says when the type left sale, and stops offering it", async () => {
    buy.mockResolvedValueOnce({ kind: "refused", code: "TICKET_TYPE_NOT_ON_SALE" });
    await open(token("PASSENGER"));

    fireEvent.click(card("Single ticket").getByRole("button", { name: "Buy for 1.50 €" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/no longer on sale/i);
    expect(card("Single ticket").queryByRole("button")).not.toBeInTheDocument();
    expect(window.sessionStorage).toHaveLength(0);
  });

  it.each([["unauthenticated"], ["forbidden"]] as const)("asks to sign in again when %s", async (kind) => {
    buy.mockResolvedValueOnce({ kind });
    await open(token("PASSENGER"));

    fireEvent.click(card("Single ticket").getByRole("button", { name: "Buy for 1.50 €" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/session has ended/i);
    expect(screen.getByRole("link", { name: /sign in again/i })).toHaveAttribute("href", "/api/session/expired");
  });

  it("sends nothing to ticketing when the session expired while the page was open", async () => {
    await open(token("PASSENGER"));
    cookieToken = undefined;

    fireEvent.click(card("Single ticket").getByRole("button", { name: "Buy for 1.50 €" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/session has ended/i);
    expect(buy).not.toHaveBeenCalled();
  });

  it("links the page from the header", async () => {
    cookieToken = undefined;
    render(await SiteHeader());

    expect(screen.getByRole("link", { name: "Tickets" })).toHaveAttribute("href", "/tickets");
  });
});
