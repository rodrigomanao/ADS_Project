// Feature 007: "Quick use" of a ticket on the next departure, in the map's stop card (US1).
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "../app/account/validate/attempt";

const validate = vi.fn();
const loadViewer = vi.fn();
vi.mock("../app/account/validate/actions", () => ({
  loadTrips: vi.fn(),
  validate: (...args: unknown[]) => validate(...args),
  loadViewer: () => loadViewer(),
}));

import { StationDepartures } from "../app/StationDepartures";

const departure = (tripId: string, time: string, more: object = {}) => ({
  lineId: "line-1", designation: "Line 1", directionId: "outbound", tripId, destination: "Coimbra-B", time, inMinutes: 5, serviceDate: "2026-12-04", ...more,
});
const passenger = (tickets = [{ id: "pass", name: "24-hour pass", expiresAt: null }]): Viewer => ({ kind: "passenger", accountId: "acc-1", tickets, firstRequestId: "req-1" });
const accepted = (request: { ticketId: string; tripId: string }) => ({
  kind: "decided",
  nextRequestId: "req-2",
  decision: {
    id: "v-1", validationRequestId: "req-1", ticketId: request.ticketId, ticketType: "PASS_24H", lineId: "line-1", directionId: "outbound",
    tripId: request.tripId, stopId: "arnado", serviceDate: "2026-12-04", result: "ACCEPTED", reason: null, decidedAt: "2026-12-04T04:50:00Z",
    ticketExpiresAt: "2026-12-05T04:50:00Z",
  },
});

async function show(viewer: Viewer, departures: object[], quickUse = true) {
  loadViewer.mockResolvedValue(viewer);
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ stopId: "arnado", serviceDay: "WEEKDAY", changesUnknown: false, departures }), { status: 200 })));
  render(<StationDepartures stopId="arnado" colours={{}} quickUse={quickUse} />);
  await screen.findAllByText(/To Coimbra-B|No more departures/);
  await act(async () => {});
}

beforeEach(() => {
  validate.mockReset();
  loadViewer.mockReset();
  window.sessionStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe("quick use in the stop card", () => {
  it("validates the ticket on the next departure from this stop, skipping a cancelled one", async () => {
    validate.mockImplementation(async (request) => accepted(request));
    await show(passenger(), [
      departure("cancelled", "04:50", { marks: { cancelled: true, delayMinutes: null, notServedStopIds: [], notices: [] } }),
      departure("next", "04:57"),
      departure("later", "05:10"),
    ]);
    // Redesigned (2026-12-07): "Quick use" opens a panel over the departures; the panel's button uses the ticket.
    const opener = screen.getByRole("button", { name: "Quick use a ticket on the 04:57 to Coimbra-B" });
    expect(opener).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: "Quick use" })).toBeNull();
    fireEvent.click(opener);
    expect(opener).toHaveAttribute("aria-expanded", "true");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Quick use on the 04:57 to Coimbra-B" })));
    expect(validate).toHaveBeenCalledWith({
      validationRequestId: "req-1", ticketId: "pass", lineId: "line-1", directionId: "outbound", tripId: "next", stopId: "arnado",
    });
    expect(screen.getByRole("status")).toHaveTextContent("Ticket validated");
  });

  it("lets the passenger choose among several tickets, and drops a single ticket once used", async () => {
    validate.mockImplementation(async (request) => ({ ...accepted(request), decision: { ...accepted(request).decision, ticketType: "SINGLE" } }));
    await show(passenger([
      { id: "single", name: "Single ticket", expiresAt: null },
      { id: "pass", name: "24-hour pass", expiresAt: null },
    ]), [departure("next", "04:57")]);
    fireEvent.click(screen.getByRole("button", { name: /^Quick use a ticket/ }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /^Quick use on the/ })));
    expect(validate.mock.calls[0][0]).toMatchObject({ ticketId: "single" });
    // Redesigned picker (2026-12-07): the remaining ticket is the only card, already chosen.
    const picker = screen.getByRole("radiogroup", { name: "Ticket" });
    expect(within(picker).getAllByRole("radio")).toHaveLength(1);
    expect(within(picker).getByRole("radio", { name: /24-hour pass/ })).toBeChecked();
    expect(screen.getByText("04:57 · To Coimbra-B")).toBeInTheDocument();
  });

  it("closes the panel with its close button and with Escape", async () => {
    await show(passenger(), [departure("next", "04:57")]);
    const opener = screen.getByRole("button", { name: /^Quick use a ticket/ });
    fireEvent.click(opener);
    fireEvent.click(screen.getByRole("button", { name: "Close quick use" }));
    expect(screen.queryByRole("region", { name: "Quick use" })).toBeNull();
    expect(opener).toHaveFocus();
    fireEvent.click(opener);
    fireEvent.keyDown(screen.getByRole("region", { name: "Quick use" }), { key: "Escape" });
    expect(screen.queryByRole("region", { name: "Quick use" })).toBeNull();
  });

  it("asks a visitor to sign in", async () => {
    await show({ kind: "visitor" }, [departure("next", "04:57")]);
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
  });

  it("offers nothing to staff", async () => {
    await show({ kind: "staff" }, [departure("next", "04:57")]);
    expect(screen.queryByText(/Quick use|Sign in/)).toBeNull();
  });

  it("offers nothing when no departure is left", async () => {
    await show(passenger(), []);
    expect(screen.queryByRole("button", { name: /Quick use/ })).toBeNull();
  });

  it("is off unless asked for", async () => {
    await show(passenger(), [departure("next", "04:57")], false);
    expect(loadViewer).not.toHaveBeenCalled();
    expect(screen.queryByText(/Quick use/)).toBeNull();
  });
});
