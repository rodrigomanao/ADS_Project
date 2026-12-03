// Feature 006 T013: server-side access to the ticket operations of `ticketing` (tickets-api.yaml; P-04, P-09).
import { buyTicket, formatPrice, listOwnTickets, listTypesOnSale, parsePrice, TICKETS_TIMEOUT_MS } from "../lib/tickets-api";

const type = {
  code: "SINGLE",
  name: "Single ticket",
  priceCents: 150,
  conditions: "One journey.",
  validity: "THIRTY_DAYS_FROM_PURCHASE",
  permittedTrips: "ONE",
};
const ticket = {
  id: "3c5e7a9b-2d4f-4a6c-8e0b-1d3f5a7c9e2b",
  ticketType: "SINGLE",
  name: "Single ticket",
  conditions: "One journey.",
  status: "ACTIVE",
  pricePaidCents: 150,
  purchasedAt: "2026-12-02T10:00:00Z",
  expiresAt: "2027-01-01T10:00:00Z",
};
const request = { purchaseRequestId: "7b1c8f7e-1111-4222-8333-444455556666", ticketType: "SINGLE" as const, priceCents: 150 };

function answer(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status });
}

describe("tickets-api", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("TICKETING_API_URL", "http://ticketing:8080/");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("lists the types on sale without a token", async () => {
    fetchMock.mockResolvedValue(answer(200, [type]));

    expect(await listTypesOnSale()).toEqual({ kind: "success", data: [type] });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://ticketing:8080/api/v1/ticket-types");
    expect(new Headers(init.headers).has("Authorization")).toBe(false);
    expect(init.cache).toBe("no-store");
  });

  it("buys with the bearer token and exactly the request given", async () => {
    fetchMock.mockResolvedValue(answer(201, ticket));

    expect(await buyTicket("token-1", request)).toEqual({ kind: "success", data: ticket });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://ticketing:8080/api/v1/tickets");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer token-1");
    expect(JSON.parse(init.body as string)).toEqual(request);
  });

  it("treats a repeated purchase (200) as a success", async () => {
    fetchMock.mockResolvedValue(answer(200, ticket));

    expect(await buyTicket("token-1", request)).toEqual({ kind: "success", data: ticket });
  });

  it("lists the caller's tickets with the bearer token", async () => {
    fetchMock.mockResolvedValue(answer(200, [{ ...ticket, expiresAt: null }]));

    expect(await listOwnTickets("token-1")).toEqual({ kind: "success", data: [{ ...ticket, expiresAt: null }] });
    expect(new Headers((fetchMock.mock.calls[0][1] as RequestInit).headers).get("Authorization")).toBe("Bearer token-1");
  });

  it.each([
    [409, "PRICE_CHANGED"],
    [409, "TICKET_TYPE_NOT_ON_SALE"],
    [409, "PURCHASE_REQUEST_REUSED"],
    [404, "TICKET_TYPE_NOT_FOUND"],
    [400, "VALIDATION_FAILED"],
  ])("maps a refusal %i %s to its code", async (status, code) => {
    fetchMock.mockResolvedValue(answer(status, { code, message: "No.", correlationId: "c-1" }));

    expect(await buyTicket("token-1", request)).toEqual({ kind: "refused", code });
  });

  it("maps 401 and 403", async () => {
    fetchMock.mockResolvedValueOnce(answer(401, { code: "UNAUTHENTICATED" }));
    expect(await buyTicket("token-1", request)).toEqual({ kind: "unauthenticated" });
    fetchMock.mockResolvedValueOnce(answer(403, { code: "FORBIDDEN" }));
    expect(await buyTicket("token-1", request)).toEqual({ kind: "forbidden" });
  });

  it.each([
    ["a network failure", () => Promise.reject(new TypeError("fetch failed"))],
    ["a timeout", () => Promise.reject(new DOMException("late", "TimeoutError"))],
    ["a 503", () => Promise.resolve(answer(503, { code: "SERVICE_UNAVAILABLE" }))],
    ["a 502 page that is not JSON", () => Promise.resolve(new Response("<html>", { status: 502 }))],
    ["a success that is not a ticket", () => Promise.resolve(answer(200, { hello: "world" }))],
    ["a refusal without a code", () => Promise.resolve(answer(409, {}))],
  ])("does not know the result after %s, and does not retry", async (_, result) => {
    fetchMock.mockImplementation(result);

    expect(await buyTicket("token-1", request)).toEqual({ kind: "unavailable" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refuses lists that do not follow the contract", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(answer(200, [{ id: 1 }])));

    expect(await listTypesOnSale()).toEqual({ kind: "unavailable" });
    expect(await listOwnTickets("token-1")).toEqual({ kind: "unavailable" });
  });

  it("gives every call 5 seconds", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    fetchMock.mockResolvedValue(answer(200, [type]));

    await listTypesOnSale();

    expect(TICKETS_TIMEOUT_MS).toBe(5000);
    expect(timeout).toHaveBeenCalledWith(5000);
  });

  it("shows cents as euros", () => {
    expect([1, 150, 450, 100000].map(formatPrice)).toEqual(["0.01 €", "1.50 €", "4.50 €", "1000.00 €"]);
  });

  it.each([
    ["1.50", 150],
    ["1,5", 150],
    [" 2 ", 200],
    ["0.01", 1],
    ["19.99", 1999],
    ["1.505", null],
    ["", null],
    ["abc", null],
    ["-1", null],
    ["1e3", null],
    ["1.", null],
  ])("reads the price %j as %j cents", (text, cents) => {
    expect(parsePrice(text)).toBe(cents);
  });
});
