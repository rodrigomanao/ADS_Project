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

    // One action per line (2026-12-01): the direction is chosen inside the dialog.
    const link = screen.getByRole("link", { name: "View stops for Line 1" });
    expect(link).toHaveAttribute("href", "/lines/line-1/stops");
    expect(link).toHaveAttribute("aria-haspopup", "dialog");
    expect(screen.getAllByRole("link", { name: /View stops/ })).toHaveLength(2);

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

    const link = screen.getByRole("link", { name: "View stops for Line 1" });
    expect(link).not.toHaveAttribute("aria-haspopup");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens a line without directions with its whole-line stops, as before directions existed", async () => {
    // No directions are seeded until 003 T009: the line keeps its single View stops action.
    const line = { lineId: "line-1", designation: "Line 1", directions: [] };
    act(() => setNetworkState({ lines: [{ ...line, stops: NETWORK[0].stops }] }));
    render(<AvailableLines result={{ kind: "success", data: [line] }} />);

    const link = screen.getByRole("link", { name: "View stops for Line 1" });
    expect(link).toHaveAttribute("href", "/lines/line-1/stops");
    expect(link).toHaveAttribute("aria-haspopup", "dialog");
    expect(screen.queryByText("No directions are currently available.")).toBeNull();

    fireEvent.click(link);

    const dialog = screen.getByRole("dialog", { name: "Line 1" });
    const route = within(dialog).getByText("3 stops, from Central Station to University.").closest(".line-route") as HTMLElement;
    expect(within(route).getAllByRole("listitem").map((item) => item.querySelector(".line-route__name")?.textContent)).toEqual([
      "Central Station",
      "Museum",
      "University",
    ]);
  });

  it("switches the direction inside the dialog and shows that direction's stops", () => {
    const stops = NETWORK[0].stops;
    const line = {
      lineId: "line-1",
      designation: "Line 1",
      directions: [
        { directionId: "outbound", originLabel: "Central Station", destinationLabel: "University" },
        { directionId: "return", originLabel: "University", destinationLabel: "Central Station" },
      ],
    };
    act(() =>
      setNetworkState({
        lines: [
          {
            ...line,
            stops,
            directions: [
              { ...line.directions[0], stops },
              { ...line.directions[1], stops: [...stops].reverse() },
            ],
          },
        ],
      }),
    );
    render(<AvailableLines result={{ kind: "success", data: [line] }} />);
    fireEvent.click(screen.getByRole("link", { name: "View stops for Line 1" }));

    const dialog = screen.getByRole("dialog", { name: "Line 1" });
    const outbound = within(dialog).getByRole("button", { name: "Central Station to University" });
    const back = within(dialog).getByRole("button", { name: "University to Central Station" });
    expect(outbound).toHaveAttribute("aria-pressed", "true");
    expect(within(dialog).getByText("3 stops, from Central Station to University.")).toBeInTheDocument();

    fireEvent.click(back);

    expect(back).toHaveAttribute("aria-pressed", "true");
    expect(outbound).toHaveAttribute("aria-pressed", "false");
    const route = within(dialog).getByText("3 stops, from University to Central Station.").closest(".line-route") as HTMLElement;
    expect(within(route).getAllByRole("listitem").map((item) => item.querySelector(".line-route__name")?.textContent)).toEqual([
      "University",
      "Museum",
      "Central Station",
    ]);
  });
});
