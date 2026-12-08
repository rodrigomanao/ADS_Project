// Feature 011 T015, T020, T025, T027: "my history" and the staff history pages (FR-001 to FR-012, FR-015; C-01, C-02).
import { render, screen } from "@testing-library/react";
import {
  getSubscriptionCounts,
  listDisruptionHistory,
  listOwnTicketHistory,
  listOwnValidations,
  listProcessedChanges,
  listValidationHistory,
  type TicketHistory,
} from "../lib/history-api";
import { listNotifications } from "../lib/notifications-api";
import type { ValidationDecision } from "../lib/validations-api";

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
vi.mock("../lib/history-api", async (original) => ({
  ...(await original<typeof import("../lib/history-api")>()),
  listOwnTicketHistory: vi.fn(),
  listOwnValidations: vi.fn(),
  listValidationHistory: vi.fn(),
  listDisruptionHistory: vi.fn(),
  listProcessedChanges: vi.fn(),
  getSubscriptionCounts: vi.fn(),
}));
vi.mock("../lib/notifications-api", async (original) => ({
  ...(await original<typeof import("../lib/notifications-api")>()),
  listNotifications: vi.fn(),
}));
// The network and one timetable, so the tables can name lines, stops and trips (found on dev, 2026-12-08).
const cachedTimetable = vi.fn();
vi.mock("../lib/timetable-cache", () => ({
  cachedLines: async () => ({
    kind: "success",
    data: [
      {
        lineId: "line-1",
        designation: "República – Serpins",
        directions: [{ directionId: "out", originLabel: "República", destinationLabel: "Serpins" }],
      },
    ],
  }),
  cachedLineStops: async () => ({
    kind: "success",
    data: { lineId: "line-1", directionId: "out", stops: [{ stopId: "s-1", name: "Portagem" }, { stopId: "s-2", name: "Açude" }] },
  }),
  cachedTimetable: (...args: unknown[]) => cachedTimetable(...args),
}));
const timetable = {
  kind: "success",
  data: {
    lineId: "line-1",
    directionId: "out",
    serviceDayType: "WEEKDAY",
    trips: [
      {
        tripId: "trip-9",
        stops: [
          { stopId: "s-0", name: "República", scheduledTime: "08:10", dayOffset: 0 },
          { stopId: "s-1", name: "Portagem", scheduledTime: "08:15", dayOffset: 0 },
          { stopId: "s-3", name: "Serpins", scheduledTime: "09:20", dayOffset: 0 },
        ],
      },
    ],
  },
};

import MyHistoryPage from "../app/account/history/page";
import StaffHistoryPage from "../app/staff/history/page";

function token(profile: string): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  return [encode({ alg: "RS256" }), encode({ sub: "a", profile, iat: now, exp: now + 3600 }), "sig"].join(".");
}

const used: TicketHistory = {
  id: "t-1",
  ticketType: "SINGLE",
  name: "Single ticket",
  pricePaidCents: 150,
  purchasedAt: "2026-12-02T10:00:00Z",
  expiresAt: "2027-01-01T10:00:00Z",
  status: "USED",
  stateChanges: [
    { status: "ACTIVE", at: "2026-12-02T10:00:00Z", derived: false },
    { status: "USED", at: "2026-12-03T08:15:00Z", derived: false },
  ],
};
const expired: TicketHistory = {
  ...used,
  id: "t-2",
  status: "EXPIRED",
  stateChanges: [
    { status: "ACTIVE", at: "2026-10-01T10:00:00Z", derived: false },
    { status: "EXPIRED", at: "2026-10-31T10:00:00Z", derived: true },
  ],
};
const attempt: ValidationDecision = {
  id: "v-1",
  validationRequestId: "r-1",
  ticketId: "3c5e7a9b-2d4f-4a6c-8e0b-1d3f5a7c9e2b",
  ticketType: "SINGLE",
  lineId: "line-1",
  directionId: "out",
  tripId: "trip-9",
  stopId: "s-1",
  serviceDate: "2026-12-03",
  result: "ACCEPTED",
  reason: null,
  decidedAt: "2026-12-03T08:15:00Z",
  ticketExpiresAt: null,
};
const refused: ValidationDecision = { ...attempt, id: "v-2", result: "REFUSED", reason: "ALREADY_VALIDATED_ON_TRIP" };

const params = (values: Record<string, string>) => ({ searchParams: Promise.resolve(values) });

describe("My history", () => {
  beforeEach(() => {
    cookieToken = token("PASSENGER");
    redirect.mockClear();
    vi.mocked(listOwnTicketHistory).mockReset().mockResolvedValue({ kind: "success", data: [used, expired] });
    vi.mocked(listOwnValidations).mockReset().mockResolvedValue({ kind: "success", data: { records: [refused, attempt], before: null } });
    vi.mocked(listNotifications).mockReset();
  });

  it("lists every ticket with its changes of state, the expiry marked as computed", async () => {
    render(await MyHistoryPage(params({})));

    expect(screen.getByRole("link", { name: "Tickets" })).toHaveAttribute("aria-current", "page");
    expect(screen.getAllByText("Used").length).toBeGreaterThan(0);
    expect(screen.getByText("3 Dec 2026, 08:15")).toBeInTheDocument();
    expect(screen.getByText("(from the expiry time)")).toBeInTheDocument();
    expect(listNotifications).not.toHaveBeenCalled();
  });

  it("shows accepted and refused attempts, a refused one not counting as a use (C-01)", async () => {
    render(await MyHistoryPage(params({ tab: "validations" })));

    expect(screen.getByText("Accepted")).toBeInTheDocument();
    expect(screen.getByText("Refused")).toBeInTheDocument();
    expect(screen.getByText(/already validated on this trip\. Not a use of the ticket\./)).toBeInTheDocument();
  });

  it("names the line, the trip and the stop of an attempt, with the identifiers as titles", async () => {
    cachedTimetable.mockReset().mockResolvedValue(timetable);
    render(await MyHistoryPage(params({ tab: "validations" })));

    expect(cachedTimetable).toHaveBeenCalledWith("line-1", "out", "WEEKDAY");
    expect(screen.getAllByText("República – Serpins")[0]).toBeInTheDocument();
    expect(screen.getAllByText("08:10 República → Serpins")[0]).toHaveAttribute("title", "trip-9");
    expect(screen.getAllByText("Portagem")[0]).toHaveAttribute("title", "s-1");
    expect(screen.queryByText("trip-9")).not.toBeInTheDocument();
  });

  it("shows the identifiers when the names cannot be read", async () => {
    cachedTimetable.mockReset().mockResolvedValue({ kind: "unavailable" });
    render(await MyHistoryPage(params({ tab: "validations" })));

    expect(screen.getAllByText("trip-9")[0]).toBeInTheDocument();
    expect(screen.getAllByText("Portagem")[0]).toBeInTheDocument();
  });

  it("shows when a notification was read, without marking anything", async () => {
    vi.mocked(listNotifications).mockResolvedValue({
      kind: "success",
      data: {
        more: false,
        notifications: [
          {
            id: 7,
            changeId: "c-1",
            because: ["My line"],
            receivedAt: "2026-12-03T09:00:00Z",
            read: true,
            readAt: "2026-12-03T09:30:00Z",
            type: "DELAY",
            scope: "LINE",
            line: { id: "line-1", name: "República – Serpins" },
            stops: [],
            periodStart: "2026-12-03T09:00:00Z",
            periodEnd: "2026-12-03T10:00:00Z",
            delayMinutes: 10,
            notice: "<b>Road works</b>",
          },
        ],
      },
    });
    render(await MyHistoryPage(params({ tab: "notifications" })));

    expect(screen.getByText(/read 3 Dec 2026, 09:30/)).toBeInTheDocument();
    expect(screen.getByText("<b>Road works</b>")).toBeInTheDocument();
  });

  it("says a part is unavailable and still shows the page (FR-015)", async () => {
    vi.mocked(listOwnTicketHistory).mockResolvedValue({ kind: "unavailable" });
    render(await MyHistoryPage(params({})));

    expect(screen.getByRole("alert")).toHaveTextContent("Tickets are temporarily unavailable");
    expect(screen.getByRole("link", { name: "Validations" })).toBeInTheDocument();
  });

  it("says when there is nothing yet", async () => {
    vi.mocked(listOwnTicketHistory).mockResolvedValue({ kind: "success", data: [] });
    render(await MyHistoryPage(params({})));

    expect(screen.getByRole("status")).toHaveTextContent("You have no tickets yet.");
  });

  it("sends a visitor to sign in", async () => {
    cookieToken = undefined;
    await expect(MyHistoryPage(params({}))).rejects.toThrow("NEXT_REDIRECT");
  });
});

describe("Staff history", () => {
  beforeEach(() => {
    cookieToken = token("STAFF");
    redirect.mockClear();
    vi.mocked(listValidationHistory).mockReset().mockResolvedValue({
      kind: "success",
      data: { from: "2026-12-01", to: "2026-12-03", accepted: 1, refused: 1, records: [refused, attempt], before: "next" },
    });
    vi.mocked(listDisruptionHistory).mockReset();
    vi.mocked(listProcessedChanges).mockReset();
    vi.mocked(getSubscriptionCounts).mockReset();
  });

  it("asks for the period and filters and shows the totals and the next page", async () => {
    render(await StaffHistoryPage(params({ from: "2026-12-01", to: "2026-12-03", result: "REFUSED", ticket: "nope" })));

    expect(listValidationHistory).toHaveBeenCalledWith(cookieToken, {
      from: "2026-12-01",
      to: "2026-12-03",
      lineId: undefined,
      tripId: undefined,
      ticketId: undefined,
      result: "REFUSED",
      before: undefined,
    });
    expect(screen.getByText(/not a ticket identifier/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Older attempts" }).getAttribute("href")).toContain("before=next");
    const ticketLinks = screen.getAllByRole("link", { name: attempt.ticketId.slice(0, 8) });
    expect(ticketLinks[0].getAttribute("href")).toBe(`/staff/history?tab=tickets&ticket=${attempt.ticketId}`);
  });

  it("explains a refused period", async () => {
    vi.mocked(listValidationHistory).mockResolvedValue({ kind: "refused", code: "INVALID_PARAMETER" });
    render(await StaffHistoryPage(params({ from: "2026-01-01", to: "2026-03-01" })));

    expect(screen.getByRole("alert")).toHaveTextContent("at most 31 days");
  });

  it("lists disruptions with who recorded and closed them", async () => {
    vi.mocked(listDisruptionHistory).mockResolvedValue({
      kind: "success",
      data: [
        {
          disruptionId: "d-1",
          type: "DELAY",
          scope: "LINE",
          lineId: "line-1",
          tripId: null,
          serviceDate: null,
          stopId: null,
          periodStart: "2026-12-03T09:00:00Z",
          periodEnd: "2026-12-03T10:00:00Z",
          delayMinutes: 10,
          affectedStopIds: ["s-2"],
          notice: null,
          state: "CLOSED",
          createdBy: "Ana",
          createdAt: "2026-12-03T08:00:00Z",
          closedBy: "Rui",
          closedAt: "2026-12-03T08:30:00Z",
        },
      ],
    });
    render(await StaffHistoryPage(params({ tab: "disruptions", from: "2026-12-03", to: "2026-12-03" })));

    expect(listDisruptionHistory).toHaveBeenCalledWith("2026-12-03", "2026-12-03");
    expect(screen.getByText("Closed")).toBeInTheDocument();
    expect(screen.getByText(/Recorded by Ana.*closed by Rui/)).toBeInTheDocument();
    expect(screen.getByText("Line República – Serpins")).toBeInTheDocument();
    expect(screen.getByText(/not served: Açude/)).toBeInTheDocument();
  });

  it("shows notifications as counts only (C-02), and one part failing alone", async () => {
    vi.mocked(listProcessedChanges).mockResolvedValue({
      kind: "success",
      data: {
        before: null,
        records: [
          {
            changeId: "c-1",
            kind: "DISRUPTION",
            processedAt: "2026-12-03T09:00:00Z",
            summary: { type: "DELAY", line: { id: "line-1", name: "República – Serpins" }, delayMinutes: 10 },
            notified: 3,
            read: 1,
          },
        ],
      },
    });
    vi.mocked(getSubscriptionCounts).mockResolvedValue({ kind: "unavailable" });
    render(await StaffHistoryPage(params({ tab: "notifications", target: "line-1", kind: "LINE" })));

    expect(screen.getByText("Delay · line República – Serpins · 10 min late")).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "3" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Subscriptions are temporarily unavailable");
    expect(screen.getByText("Counts only: no passenger is identified here.")).toBeInTheDocument();
  });
});
