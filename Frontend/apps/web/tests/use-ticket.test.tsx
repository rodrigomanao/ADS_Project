// Feature 007: use one of the passenger's tickets from an open trip card of the timetables (US1; FR-005).
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ValidationOutcome } from "../app/account/validate/attempt";

const validate = vi.fn();
vi.mock("../app/account/validate/actions", () => ({
  loadTrips: vi.fn(),
  validate: (...args: unknown[]) => validate(...args),
}));

import { JourneyPlanner, type Viewer } from "../app/timetables/JourneyPlanner";

const stopsOf = (prefix: string, times: string[]) => times.map((time, n) => ({ stopId: `${prefix}${n}`, name: `Stop ${prefix}${n}`, time }));
const legA = { lineId: "line-1", designation: "Line 1", directionId: "outbound", tripId: "trip-a", destination: "Serpins", stops: stopsOf("a", ["08:00", "08:10"]) };
const legB = { lineId: "line-2", designation: "Line 2", directionId: "return", tripId: "trip-b", destination: "Lousã", stops: stopsOf("b", ["08:15", "08:30"]) };

const passenger = (tickets = [
  { id: "single", name: "Single ticket", expiresAt: "2027-01-01T10:00:00Z" },
  { id: "pass", name: "24-hour pass", expiresAt: null },
]): Viewer => ({ kind: "passenger", accountId: "acc-1", tickets, firstRequestId: "req-1" });

function decided(request: { ticketId: string; tripId: string }, result: "ACCEPTED" | "REFUSED", reason: string | null): ValidationOutcome {
  return {
    kind: "decided",
    nextRequestId: "req-2",
    decision: {
      id: "v-1", validationRequestId: "req-1", ticketId: request.ticketId, ticketType: request.ticketId === "single" ? "SINGLE" : "PASS_24H",
      lineId: "line-1", directionId: "outbound", tripId: request.tripId, stopId: "a0", serviceDate: "2026-12-02",
      result, reason: reason as never, decidedAt: "2026-12-02T07:00:00Z", ticketExpiresAt: null,
    },
  };
}

async function show(viewer: Viewer, legs: object[] = [legA]) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const query = new URL(url, "http://localhost").searchParams;
    return new Response(JSON.stringify({
      from: query.get("from"), to: query.get("to"), serviceDay: query.get("day"), after: query.get("after"), changesUnknown: false,
      journeys: [{ legs, departure: "08:00", arrival: "08:30", departs: 480, arrives: 510, minutes: 30, changes: legs.length - 1 }],
    }), { status: 200 });
  }));
  render(<JourneyPlanner intro={null} lines={[]} stops={[{ stopId: "a0", name: "Stop a0", lineIds: [] }, { stopId: "b1", name: "Stop b1", lineIds: [] }]} quick={[]} initialFrom="a0" initialTo="b1" viewer={viewer} />);
  const [summary] = await screen.findAllByRole("button", { expanded: false });
  fireEvent.click(summary);
  return summary.closest("li")!;
}

beforeEach(() => {
  // Wednesday 2 December 2026, 07:00 in Lisbon: the 08:00 journey is still to come.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-02T07:00:00Z"));
  vi.stubGlobal("scrollTo", vi.fn());
  validate.mockReset();
  window.sessionStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("use a ticket on a trip of the timetables", () => {
  it("validates the chosen ticket on the leg's trip at its boarding stop", async () => {
    validate.mockImplementation(async (request) => decided(request, "ACCEPTED", null));
    const card = await show(passenger());
    const form = within(card).getByRole("form", { name: /Line 1 trip from Stop a0/ });
    // Redesigned picker (2026-12-07): the tickets are cards (radio buttons) under "Use a ticket at …".
    const picker = within(form).getByRole("radiogroup", { name: "Use a ticket at Stop a0" });
    fireEvent.click(within(picker).getByRole("radio", { name: /24-hour pass/ }));
    await act(async () => fireEvent.click(within(form).getByRole("button", { name: "Validate" })));
    expect(validate).toHaveBeenCalledWith({
      validationRequestId: "req-1", ticketId: "pass", lineId: "line-1", directionId: "outbound", tripId: "trip-a", stopId: "a0",
    });
    expect(within(card).getByRole("status")).toHaveTextContent("Ticket validated");
  });

  it("no longer offers a single ticket once accepted, and the next attempt has a new identifier", async () => {
    validate.mockImplementation(async (request) => decided(request, "ACCEPTED", null));
    const card = await show(passenger());
    await act(async () => fireEvent.click(within(card).getByRole("button", { name: "Validate" })));
    const picker = within(card).getByRole("radiogroup", { name: "Use a ticket at Stop a0" });
    expect(within(picker).getAllByRole("radio").map((radio) => (radio as HTMLInputElement).value)).toEqual(["pass"]);
    await act(async () => fireEvent.click(within(card).getByRole("button", { name: "Validate" })));
    expect(validate.mock.calls[1][0]).toMatchObject({ validationRequestId: "req-2", ticketId: "pass" });
  });

  it("shows a refusal with its reason, on the leg it was for only", async () => {
    validate.mockImplementation(async (request) => decided(request, "REFUSED", "TICKET_USED"));
    const card = await show(passenger(), [legA, legB]);
    expect(card).toHaveTextContent("A single ticket is for one trip only");
    const second = within(card).getByRole("form", { name: /Line 2 trip from Stop b0/ });
    await act(async () => fireEvent.click(within(second).getByRole("button", { name: "Validate" })));
    expect(validate.mock.calls[0][0]).toMatchObject({ lineId: "line-2", directionId: "return", tripId: "trip-b", stopId: "b0" });
    const legs = card.querySelectorAll(".journey__leg");
    expect(legs[1]).toHaveTextContent("Ticket not validated. This ticket was already used.");
    expect(legs[0]).not.toHaveTextContent("Ticket not validated");
  });

  it("offers to send a lost answer again, unchanged", async () => {
    validate.mockResolvedValueOnce({ kind: "unknown" });
    const card = await show(passenger());
    await act(async () => fireEvent.click(within(card).getByRole("button", { name: "Validate" })));
    expect(within(card).getByRole("button", { name: "Validate" })).toBeDisabled();
    validate.mockImplementation(async (request) => decided(request, "ACCEPTED", null));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Send it again" })));
    expect(validate.mock.calls[1][0]).toEqual(validate.mock.calls[0][0]);
    expect(screen.queryByRole("button", { name: "Send it again" })).not.toBeInTheDocument();
  });

  it("points a passenger without active tickets to buying one", async () => {
    const card = await show(passenger([]));
    expect(within(card).getByRole("link", { name: "Buy a ticket" })).toHaveAttribute("href", "/tickets");
  });

  it("asks a visitor to sign in", async () => {
    const card = await show({ kind: "visitor" });
    expect(within(card).getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    expect(within(card).queryByRole("form")).toBeNull();
  });

  it("offers nothing to staff", async () => {
    const card = await show({ kind: "staff" });
    expect(within(card).queryByText(/Use a ticket|Sign in/)).toBeNull();
  });

  it("offers nothing for a journey already over", async () => {
    vi.setSystemTime(new Date("2026-12-02T09:00:00Z"));
    const card = await show(passenger());
    expect(within(card).queryByText(/Use a ticket/)).toBeNull();
  });
});
