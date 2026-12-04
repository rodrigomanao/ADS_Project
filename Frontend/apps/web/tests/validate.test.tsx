// Feature 007 T019: the validator page (US1; FR-002, FR-005, C-01).
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ValidationOutcome } from "../app/account/validate/attempt";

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
const loadTrips = vi.fn();
const validate = vi.fn();
vi.mock("../app/account/validate/actions", () => ({
  loadTrips: (...args: unknown[]) => loadTrips(...args),
  validate: (...args: unknown[]) => validate(...args),
}));

import Validator from "../app/account/validate/Validator";

const lines = [
  {
    lineId: "line-1",
    designation: "Line 1",
    directions: [
      { directionId: "outbound", label: "To Serpins" },
      { directionId: "return", label: "To Coimbra" },
    ],
  },
];
const tickets = [
  { id: "ticket-a", name: "Single ticket", expiresAt: "2027-01-01T10:00:00Z" },
  { id: "ticket-b", name: "24-hour pass", expiresAt: null },
];
const trips = {
  kind: "trips",
  serviceDate: "2026-12-03",
  trips: [
    {
      tripId: "t-1",
      departure: "09:50",
      stops: [
        { stopId: "s-a", name: "Stop A", time: "09:50" },
        { stopId: "s-b", name: "Stop B", time: "10:20" },
      ],
    },
  ],
};

function decided(result: "ACCEPTED" | "REFUSED", reason: string | null): ValidationOutcome {
  return {
    kind: "decided",
    nextRequestId: "next-id",
    decision: {
      id: "v-1",
      validationRequestId: "first-id",
      ticketId: "ticket-b",
      ticketType: "PASS_24H",
      lineId: "line-1",
      directionId: "outbound",
      tripId: "t-1",
      stopId: "s-b",
      serviceDate: "2026-12-03",
      result,
      reason: reason as never,
      decidedAt: "2026-12-03T10:00:00Z",
      ticketExpiresAt: result === "ACCEPTED" ? "2026-12-04T10:00:00Z" : null,
    },
  };
}

async function renderValidator() {
  render(<Validator accountId="acc" tickets={tickets} lines={lines} firstRequestId="first-id" chosenTicket="ticket-b" />);
  await screen.findByLabelText("Trip (departure)");
}

describe("validator", () => {
  beforeEach(() => {
    loadTrips.mockReset().mockResolvedValue(trips);
    validate.mockReset();
    window.sessionStorage.clear();
    cookieToken = undefined;
  });

  it("sends the chosen ticket, trip and stop with the attempt identifier", async () => {
    validate.mockResolvedValue(decided("ACCEPTED", null));
    await renderValidator();

    expect(screen.getByLabelText("Ticket")).toHaveValue("ticket-b");
    fireEvent.change(screen.getByLabelText("Stop"), { target: { value: "s-b" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Validate" })));

    expect(loadTrips).toHaveBeenCalledWith("line-1", "outbound");
    expect(validate).toHaveBeenCalledWith({
      validationRequestId: "first-id",
      ticketId: "ticket-b",
      lineId: "line-1",
      directionId: "outbound",
      tripId: "t-1",
      stopId: "s-b",
    });
    expect(screen.getByRole("status")).toHaveTextContent("Ticket validated");
    expect(screen.getByRole("status")).toHaveTextContent("valid until");
    expect(window.sessionStorage.getItem("metro-validation")).toBeNull();
  });

  it("explains a refusal in words and uses a new identifier for the next attempt", async () => {
    validate.mockResolvedValue(decided("REFUSED", "ALREADY_VALIDATED_ON_TRIP"));
    await renderValidator();

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Validate" })));
    expect(screen.getByRole("alert")).toHaveTextContent("already validated on this trip");

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Validate" })));
    expect(validate.mock.calls[1][0].validationRequestId).toBe("next-id");
  });

  it("keeps a lost attempt and sends it again unchanged", async () => {
    validate.mockResolvedValueOnce({ kind: "unknown" });
    await renderValidator();

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Validate" })));
    expect(screen.getByRole("alert")).toHaveTextContent("The answer to your last validation was lost");
    expect(screen.getByRole("button", { name: "Validate" })).toBeDisabled();
    expect(JSON.parse(window.sessionStorage.getItem("metro-validation") as string).request.validationRequestId).toBe(
      "first-id",
    );

    validate.mockResolvedValueOnce(decided("ACCEPTED", null));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Send it again" })));
    expect(validate.mock.calls[1][0].validationRequestId).toBe("first-id");
    expect(screen.getByRole("status")).toHaveTextContent("Ticket validated");
    expect(screen.queryByRole("button", { name: "Send it again" })).not.toBeInTheDocument();
  });

  it("offers a stored attempt of this account after a reload", async () => {
    window.sessionStorage.setItem(
      "metro-validation",
      JSON.stringify({
        accountId: "acc",
        request: { validationRequestId: "old", ticketId: "ticket-a", lineId: "line-1", directionId: "outbound", tripId: "t-1", stopId: "s-a" },
      }),
    );
    validate.mockResolvedValue(decided("ACCEPTED", null));
    await renderValidator();

    expect(screen.getByRole("button", { name: "Validate" })).toBeDisabled();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Send it again" })));
    expect(validate.mock.calls[0][0].validationRequestId).toBe("old");
  });

  it("says when there are no active tickets", () => {
    render(<Validator accountId="acc" tickets={[]} lines={lines} firstRequestId="first-id" />);
    expect(screen.getByRole("status")).toHaveTextContent("no active tickets");
    expect(screen.getByRole("link", { name: "Buy a ticket" })).toHaveAttribute("href", "/tickets");
  });

  it("says when today's trips cannot be loaded", async () => {
    loadTrips.mockResolvedValue({ kind: "unavailable" });
    render(<Validator accountId="acc" tickets={tickets} lines={lines} firstRequestId="first-id" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("temporarily unavailable");
    expect(screen.getByRole("button", { name: "Validate" })).toBeDisabled();
  });
});
