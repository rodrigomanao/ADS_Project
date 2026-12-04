// Feature 007 T019: the staff page of validation activity (US3; FR-011, FR-012, A-04).
import { render, screen, within } from "@testing-library/react";

let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "metro_session" && cookieToken ? { name, value: cookieToken } : undefined),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));
vi.mock("../lib/timetable-cache", () => ({
  cachedLines: async () => ({ kind: "success", data: [{ lineId: "line-1", designation: "Line 1", directions: [] }] }),
}));
const listValidationActivity = vi.fn();
const getTicketUsage = vi.fn();
vi.mock("../lib/validations-api", async (original) => ({
  ...(await original<typeof import("../lib/validations-api")>()),
  listValidationActivity: (...args: unknown[]) => listValidationActivity(...args),
  getTicketUsage: (...args: unknown[]) => getTicketUsage(...args),
}));

import StaffValidationsPage from "../app/staff/validations/page";

function token(): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  return [encode({ alg: "RS256" }), encode({ sub: "s", profile: "STAFF", iat: now, exp: now + 3600 }), "sig"].join(".");
}

const TICKET = "3c5e7a9b-2d4f-4a6c-8e0b-1d3f5a7c9e2b";
const attempt = (id: string, result: "ACCEPTED" | "REFUSED", reason: string | null) => ({
  id,
  validationRequestId: id,
  ticketId: TICKET,
  ticketType: "SINGLE",
  lineId: "line-1",
  directionId: "outbound",
  tripId: "t-1",
  stopId: "s-a",
  serviceDate: "2026-12-03",
  result,
  reason,
  decidedAt: "2026-12-03T10:00:00Z",
  ticketExpiresAt: null,
});

describe("staff validation activity", () => {
  beforeEach(() => {
    cookieToken = token();
    listValidationActivity.mockReset().mockResolvedValue({
      kind: "success",
      data: {
        serviceDate: "2026-12-03",
        accepted: 1,
        refused: 1,
        truncated: false,
        attempts: [attempt("b", "REFUSED", "TICKET_USED"), attempt("a", "ACCEPTED", null)],
      },
    });
    getTicketUsage.mockReset();
  });

  it("lists the attempts of the chosen day with totals and reasons", async () => {
    render(await StaffValidationsPage({ searchParams: Promise.resolve({ date: "2026-12-03", line: "line-1", result: "REFUSED" }) }));

    expect(listValidationActivity).toHaveBeenCalledWith(cookieToken, {
      serviceDate: "2026-12-03",
      lineId: "line-1",
      tripId: undefined,
      result: "REFUSED",
    });
    expect(screen.getByRole("status")).toHaveTextContent("1 accepted");
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent("Refused");
    expect(rows[1]).toHaveTextContent("already used");
    expect(rows[2]).toHaveTextContent("Accepted");
  });

  it("looks up one ticket and shows its attempts", async () => {
    getTicketUsage.mockResolvedValue({
      kind: "success",
      data: {
        ticketId: TICKET,
        ticketType: "SINGLE",
        status: "USED",
        purchasedAt: "2026-12-02T10:00:00Z",
        expiresAt: null,
        attempts: [attempt("a", "ACCEPTED", null)],
      },
    });

    render(await StaffValidationsPage({ searchParams: Promise.resolve({ ticket: TICKET }) }));

    expect(getTicketUsage).toHaveBeenCalledWith(cookieToken, TICKET);
    expect(screen.getByText("Used")).toBeInTheDocument();
    expect(screen.getAllByRole("table")).toHaveLength(2);
  });

  it("does not ask for something that is not a ticket identifier", async () => {
    render(await StaffValidationsPage({ searchParams: Promise.resolve({ ticket: "abc" }) }));

    expect(getTicketUsage).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("not a ticket identifier");
  });

  it("says when the activity is unavailable", async () => {
    listValidationActivity.mockResolvedValue({ kind: "unavailable" });

    render(await StaffValidationsPage({ searchParams: Promise.resolve({}) }));

    expect(screen.getByRole("alert")).toHaveTextContent("temporarily unavailable");
  });
});
