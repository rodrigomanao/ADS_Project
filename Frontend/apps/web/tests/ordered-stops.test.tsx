import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AvailableLines } from "../app/AvailableLines";
import { LineStopsView } from "../app/LineStopsView";
import { getLineStops } from "../lib/core-api";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ordered stops passenger flow", () => {
  it("offers a View stops link for each available line", () => {
    render(
      <AvailableLines
        result={{
          kind: "success",
          data: [
            {
              lineId: "line-1",
              designation: "Line 1",
              directions: [{ directionId: "outbound", originLabel: "A", destinationLabel: "B" }],
            },
            {
              lineId: "line-2",
              designation: "Line 2",
              directions: [{ directionId: "return", originLabel: "B", destinationLabel: "A" }],
            },
          ],
        }}
      />,
    );

    // One action per line; the direction is chosen in the dialog or on the stops page (2026-12-01).
    const links = screen.getAllByRole("link", { name: /View stops for/ });
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/lines/line-1/stops", "/lines/line-2/stops"]);
  });

  it("loads and shows only the selected line's stops in the returned order", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            lineId: "line-1",
            directionId: "outbound",
            stops: [
              { stopId: "stop-central", name: "Central Station" },
              { stopId: "stop-museum", name: "Museum" },
              { stopId: "stop-university", name: "University" },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            lineId: "line-2",
            directionId: "return",
            stops: [
              { stopId: "stop-central", name: "Central Station" },
              { stopId: "stop-harbour", name: "Harbour" },
            ],
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    const lineOne = {
      lineId: "line-1",
      designation: "Line 1",
      directions: [{ directionId: "outbound", originLabel: "A", destinationLabel: "B" }],
    };
    const lineTwo = {
      lineId: "line-2",
      designation: "Line 2",
      directions: [{ directionId: "return", originLabel: "B", destinationLabel: "A" }],
    };
    const lineOneResult = await getLineStops("line-1", "outbound");
    const firstPage = render(
      <LineStopsView line={lineOne} direction={lineOne.directions[0]} result={lineOneResult} />,
    );

    const firstSequence = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(firstSequence.map((stop) => stop.textContent)).toEqual(["Central Station", "Museum", "University"]);

    firstPage.unmount();
    const lineTwoResult = await getLineStops("line-2", "return");
    render(<LineStopsView line={lineTwo} direction={lineTwo.directions[0]} result={lineTwoResult} />);

    const secondSequence = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(secondSequence.map((stop) => stop.textContent)).toEqual(["Central Station", "Harbour"]);
    expect(screen.queryByText("Museum")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://localhost:8080/api/v2/lines/line-1/stops?directionId=outbound",
      expect.objectContaining({ cache: "no-store", signal: expect.any(AbortSignal) }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "http://localhost:8080/api/v2/lines/line-2/stops?directionId=return",
      expect.objectContaining({ cache: "no-store", signal: expect.any(AbortSignal) }),
    );
  });

  it("distinguishes an empty line, a missing line, and an unavailable service", () => {
    const line = {
      lineId: "line-empty",
      designation: "Empty line",
      directions: [{ directionId: "outbound", originLabel: "A", destinationLabel: "B" }],
    };
    const direction = line.directions[0];
    const { rerender } = render(
      <LineStopsView
        line={line}
        direction={direction}
        result={{ kind: "success", data: { lineId: "line-empty", directionId: "outbound", stops: [] } }}
      />,
    );
    expect(screen.getByText("This direction has no configured stops.")).toBeInTheDocument();

    rerender(<LineStopsView line={line} direction={direction} result={{ kind: "not-found" }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Line or direction was not found.");

    rerender(<LineStopsView line={line} direction={direction} result={{ kind: "unavailable" }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("temporarily unavailable");
  });
});
