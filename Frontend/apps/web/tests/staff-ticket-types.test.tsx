// Feature 006 T020: the staff page of ticket types (FR-012, FR-014, FR-015, FR-017; P-04).
import { fireEvent, render, screen, within } from "@testing-library/react";

let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "metro_session" && cookieToken ? { name, value: cookieToken } : undefined),
  }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));

import StaffPage from "../app/staff/page";
import StaffTicketTypesPage from "../app/staff/ticket-types/page";

function token(): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  return [encode({ alg: "RS256" }), encode({ sub: "s", profile: "STAFF", iat: now, exp: now + 3600 }), "sig"].join(".");
}

const single = {
  code: "SINGLE",
  name: "Single ticket",
  priceCents: 150,
  conditions: "One journey.",
  validity: "THIRTY_DAYS_FROM_PURCHASE",
  permittedTrips: "ONE",
  onSale: true,
  version: 1,
  updatedAt: "2026-12-02T10:00:00Z",
};
const pass = {
  ...single,
  code: "PASS_24H",
  name: "24-hour pass",
  priceCents: 450,
  conditions: "Unlimited journeys.",
  validity: "TWENTY_FOUR_HOURS_FROM_FIRST_VALIDATION",
  permittedTrips: "UNLIMITED",
  onSale: false,
};

function answer(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status });
}

describe("Staff ticket types page", () => {
  const fetchMock = vi.fn();
  /** What `ticketing` answers to each PUT, in order. */
  let updates: (() => Response | Promise<Response>)[];
  let list: () => Response | Promise<Response>;

  beforeEach(() => {
    cookieToken = token();
    updates = [];
    list = () => answer(200, [single, pass]);
    fetchMock.mockReset().mockImplementation(async (_url: string, init: RequestInit) =>
      init.method === "PUT" ? (updates.shift() ?? (() => answer(500, {})))() : list(),
    );
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const form = (name: string) => within(screen.getByRole("form", { name }));
  const puts = () => fetchMock.mock.calls.filter(([, init]) => (init as RequestInit).method === "PUT");
  const type = (label: string, value: string, name = "Single ticket") =>
    fireEvent.change(form(name).getByLabelText(label), { target: { value } });
  const save = (name = "Single ticket") => fireEvent.click(form(name).getByRole("button", { name: "Save" }));

  it("shows both types, on sale or not, with the price in euros and the validity as text", async () => {
    render(await StaffTicketTypesPage());

    const first = form("Single ticket");
    expect(first.getByLabelText("Name")).toHaveValue("Single ticket");
    expect(first.getByLabelText("Price (€)")).toHaveValue("1.50");
    expect(first.getByLabelText("Conditions")).toHaveValue("One journey.");
    expect(first.getByLabelText("On sale")).toBeChecked();
    expect(first.getByText(/30 days from purchase/)).toBeInTheDocument();
    expect(form("24-hour pass").getByLabelText("On sale")).not.toBeChecked();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/staff\/ticket-types$/);
    expect(new Headers(init.headers).get("Authorization")).toBe(`Bearer ${cookieToken}`);
  });

  it("saves every field with the version that was read, and uses the new version next", async () => {
    updates = [
      () => answer(200, { ...single, name: "Urban ticket", priceCents: 175, onSale: false, version: 2 }),
      () => answer(200, { ...single, name: "Urban ticket", priceCents: 180, onSale: false, version: 3 }),
    ];
    render(await StaffTicketTypesPage());

    type("Name", "Urban ticket");
    type("Price (€)", "1,75");
    fireEvent.click(form("Single ticket").getByLabelText("On sale"));
    save();

    expect(await screen.findByRole("status")).toHaveTextContent(/saved/i);
    const [url, init] = puts()[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/staff\/ticket-types\/SINGLE$/);
    expect(new Headers(init.headers).get("Authorization")).toBe(`Bearer ${cookieToken}`);
    expect(JSON.parse(init.body as string)).toEqual({
      name: "Urban ticket",
      priceCents: 175,
      conditions: "One journey.",
      onSale: false,
      version: 1,
    });
    expect(form("Urban ticket").getByLabelText("Price (€)")).toHaveValue("1.75");
    expect(form("Urban ticket").getByLabelText("On sale")).not.toBeChecked();

    type("Price (€)", "1.80", "Urban ticket");
    save("Urban ticket");
    await vi.waitFor(() => expect(puts()).toHaveLength(2));
    expect(JSON.parse((puts()[1][1] as RequestInit).body as string)).toMatchObject({ priceCents: 180, version: 2 });
  });

  it.each(["1.505", "abc", ""])("refuses the price %j next to its field, without calling ticketing", async (price) => {
    render(await StaffTicketTypesPage());

    type("Price (€)", price);
    save();

    // Looked up again each time: the fields are drawn anew with every answer.
    const input = () => form("Single ticket").getByLabelText("Price (€)");
    await vi.waitFor(() => expect(input()).toHaveAccessibleDescription(/two decimal places/i));
    expect(input()).toHaveValue(price);
    expect(puts()).toHaveLength(0);
  });

  it("shows the field errors of ticketing next to the fields and keeps what was typed", async () => {
    updates = [
      () =>
        answer(400, {
          code: "VALIDATION_FAILED",
          message: "No.",
          correlationId: "c",
          fieldErrors: [
            { field: "name", message: "must not be blank" },
            { field: "priceCents", message: "must be at most 1000 euros" },
            { field: "conditions", message: "must not be blank" },
          ],
        }),
    ];
    render(await StaffTicketTypesPage());

    type("Name", " ");
    type("Price (€)", "2000");
    save();

    const first = form("Single ticket");
    await vi.waitFor(() => expect(first.getByLabelText("Name")).toHaveAccessibleDescription("must not be blank"));
    expect(first.getByLabelText("Price (€)")).toHaveAccessibleDescription("must be at most 1000 euros");
    expect(first.getByLabelText("Conditions")).toHaveAccessibleDescription("must not be blank");
    expect(first.getByLabelText("Price (€)")).toHaveValue("2000");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows the current values when someone else changed the type", async () => {
    updates = [() => answer(409, { code: "TICKET_TYPE_CHANGED", message: "No.", correlationId: "c" })];
    render(await StaffTicketTypesPage());
    list = () => answer(200, [{ ...single, name: "Changed by another", priceCents: 300, version: 5 }, pass]);

    type("Price (€)", "1.75");
    save();

    expect(await screen.findByRole("alert")).toHaveTextContent(/changed by someone else/i);
    const changed = form("Changed by another");
    expect(changed.getByLabelText("Price (€)")).toHaveValue("3.00");
    updates = [() => answer(200, { ...single, name: "Changed by another", priceCents: 300, version: 6 })];
    fireEvent.click(changed.getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(puts()).toHaveLength(2));
    expect(JSON.parse((puts()[1][1] as RequestInit).body as string)).toMatchObject({ version: 5 });
  });

  it("says when it is not known whether the change was saved, and keeps what was typed", async () => {
    updates = [() => Promise.reject(new TypeError("fetch failed"))];
    render(await StaffTicketTypesPage());

    type("Price (€)", "1.75");
    save();

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not confirm/i);
    expect(form("Single ticket").getByLabelText("Price (€)")).toHaveValue("1.75");
  });

  it("asks to sign in again when the session ended", async () => {
    updates = [() => answer(401, { code: "UNAUTHENTICATED" })];
    render(await StaffTicketTypesPage());

    save();

    expect(await screen.findByRole("alert")).toHaveTextContent(/session has ended/i);
    expect(screen.getByRole("link", { name: /sign in again/i })).toHaveAttribute("href", "/api/session/expired");
  });

  it("says when ticketing is unavailable", async () => {
    list = () => Promise.reject(new TypeError("fetch failed"));
    render(await StaffTicketTypesPage());

    expect(screen.getByRole("alert")).toHaveTextContent(/temporarily unavailable/i);
  });

  it("goes through the expired-session route on a 401", async () => {
    list = () => answer(401, { code: "UNAUTHENTICATED" });

    await expect(StaffTicketTypesPage()).rejects.toThrow("NEXT_REDIRECT /api/session/expired");
  });

  it("is linked from the staff area", async () => {
    render(await StaffPage());

    expect(screen.getByRole("link", { name: "Ticket types" })).toHaveAttribute("href", "/staff/ticket-types");
  });
});
