// T027 — passenger profile page (FR-009; plan.md P-08; spec 005 US4).
import { fireEvent, render, screen } from "@testing-library/react";

const redirect = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT ${url}`);
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  redirect: (url: string) => redirect(url),
}));

const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));

let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "metro_session" && cookieToken ? { name, value: cookieToken } : undefined,
  }),
}));

// The account page also lists the newest tickets (006); here they come from a stub, so the core calls these tests
// inspect stay the only fetches.
vi.mock("../lib/tickets-api", async (original) => ({
  ...(await original<typeof import("../lib/tickets-api")>()),
  listOwnTickets: vi.fn(async () => ({ kind: "success", data: [] })),
}));

// And the number of unread notifications (009), for the same reason.
vi.mock("../lib/notifications-api", async (original) => ({
  ...(await original<typeof import("../lib/notifications-api")>()),
  countUnread: vi.fn(async () => ({ kind: "success", data: { unread: 0 } })),
}));

import AccountPage from "../app/account/page";

function fakeToken(): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  return [
    encode({ alg: "RS256", typ: "JWT", kid: "metro-core-1" }),
    encode({ iss: "metro-core", aud: "metro", sub: "0b6f5c1e-0000-4000-8000-000000000001", profile: "PASSENGER", iat: now, exp: now + 28800 }),
    "signature",
  ].join(".");
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const account = {
  id: "0b6f5c1e-0000-4000-8000-000000000001",
  name: "Ana Silva",
  email: "ana@example.test",
  profile: "PASSENGER",
  createdAt: "2026-11-28T10:00:00Z",
};

describe("Profile page", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    redirect.mockClear();
    cookieToken = fakeToken();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the passenger's own data, with the email read-only", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, account));

    render(await AccountPage());

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/accounts\/me$/);
    expect(init.method).toBe("GET");
    expect(new Headers(init.headers).get("Authorization")).toBe(`Bearer ${cookieToken}`);
    expect(screen.getByLabelText("Name")).toHaveValue("Ana Silva");
    expect(screen.getByLabelText("Email")).toHaveValue("ana@example.test");
    expect(screen.getByLabelText("Email")).toHaveAttribute("readonly");
  });

  it("saves a new name and shows the saved name", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, account))
      .mockResolvedValueOnce(jsonResponse(200, { ...account, name: "Ana Maria Silva" }));
    render(await AccountPage());

    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Ana Maria Silva" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("status")).toHaveTextContent(/saved/i);
    expect(screen.getByLabelText("Name")).toHaveValue("Ana Maria Silva");
    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/accounts\/me$/);
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual({ name: "Ana Maria Silva" });
    expect(new Headers(init.headers).get("Authorization")).toBe(`Bearer ${cookieToken}`);
    // The header greets by name: it is drawn again with the new one (found on dev, 2026-12-08).
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("shows the field error for an empty name", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, account))
      .mockResolvedValueOnce(
        jsonResponse(400, {
          code: "VALIDATION_FAILED",
          message: "Some fields are invalid.",
          correlationId: "c-5",
          fieldErrors: [{ field: "name", message: "Name must have 1 to 100 characters." }],
        }),
      );
    render(await AccountPage());

    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Name must have 1 to 100 characters.")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveAccessibleDescription("Name must have 1 to 100 characters.");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
