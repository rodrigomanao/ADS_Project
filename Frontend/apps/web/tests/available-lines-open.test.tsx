// Feature 001 (RF-02): an available line opens in place and shows its whole route in core's order.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AvailableLines } from "../app/AvailableLines";
import { setNetworkState } from "../app/ui/network-store";

const LINES = [
  {
    lineId: "line-1",
    designation: "Line 1",
    directions: [{ directionId: "outbound", originLabel: "Central", destinationLabel: "University" }],
  },
  {
    lineId: "line-2",
    designation: "Line 2",
    directions: [{ directionId: "return", originLabel: "Harbour", destinationLabel: "Central" }],
  },
];
const NETWORK = [
  {
    ...LINES[0],
    directions: [
      {
        ...LINES[0].directions[0],
        stops: [
          { stopId: "stop-central", name: "Central Station" },
          { stopId: "stop-museum", name: "Museum" },
          { stopId: "stop-university", name: "University" },
        ],
      },
    ],
    stops: [
      { stopId: "stop-central", name: "Central Station" },
      { stopId: "stop-museum", name: "Museum" },
      { stopId: "stop-university", name: "University" },
    ],
  },
  {
    ...LINES[1],
    directions: [
      {
        ...LINES[1].directions[0],
        stops: [
          { stopId: "stop-central", name: "Central Station" },
          { stopId: "stop-harbour", name: "Harbour" },
        ],
      },
    ],
    stops: [{ stopId: "stop-central", name: "Central Station" }, { stopId: "stop-harbour", name: "Harbour" }],
  },
];

afterEach(() => {
  cleanup();
  act(() => setNetworkState({ lines: null }));
});

describe("available lines opened on top of the page", () => {
  it("opens a line in a dialog with its stops in order and marks the stop shared with another line", async () => {
    act(() => setNetworkState({ lines: NETWORK }));
    render(<AvailableLines result={{ kind: "success", data: LINES }} />);

    const link = screen.getByRole("link", { name: "View stops from Central to University for Line 1" });
    expect(link).toHaveAttribute("href", "/lines/line-1/stops?directionId=outbound");
    expect(link).toHaveAttribute("aria-haspopup", "dialog");

    fireEvent.click(link);

    const dialog = screen.getByRole("dialog", { name: "Line 1" });
    const route = within(dialog).getByText("3 stops, from Central Station to University.").closest(".line-route") as HTMLElement;
    const stops = within(route).getAllByRole("listitem");
    expect(stops.map((item) => item.querySelector(".line-route__name")?.textContent)).toEqual(["Central Station", "Museum", "University"]);
    expect(within(stops[0]).getByText("Line 2")).toBeInTheDocument();
    expect(within(dialog).queryByRole("link")).toBeNull();

    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    // The panel shrinks back into its card before the dialog closes.
    await waitFor(() => expect(screen.queryByText("3 stops, from Central Station to University.")).toBeNull());
  });

  it("keeps the link to the stops page when the network is not loaded on the page", () => {
    render(<AvailableLines result={{ kind: "success", data: LINES }} />);

    const link = screen.getByRole("link", { name: "View stops from Central to University for Line 1" });
    expect(link).not.toHaveAttribute("aria-haspopup");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
