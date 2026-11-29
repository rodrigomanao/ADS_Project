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
            { lineId: "line-1", designation: "Line 1" },
            { lineId: "line-2", designation: "Line 2" },
          ],
        }}
      />,
    );

    const links = screen.getAllByRole("link", { name: /View stops for/ });
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/lines/line-1/stops",
      "/lines/line-2/stops",
    ]);
  });

  it("loads and shows only the selected line's stops in the returned order", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            lineId: "line-1",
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
            stops: [
              { stopId: "stop-central", name: "Central Station" },
              { stopId: "stop-harbour", name: "Harbour" },
            ],
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    const lineOneResult = await getLineStops("line-1");
    const lineOne = render(<LineStopsView lineId="line-1" result={lineOneResult} />);

    const firstSequence = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(firstSequence.map((stop) => stop.textContent)).toEqual(["Central Station", "Museum", "University"]);

    lineOne.unmount();
    const lineTwoResult = await getLineStops("line-2");
    render(<LineStopsView lineId="line-2" result={lineTwoResult} />);

    const secondSequence = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(secondSequence.map((stop) => stop.textContent)).toEqual(["Central Station", "Harbour"]);
    expect(screen.queryByText("Museum")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "http://localhost:8080/api/v1/lines/line-1/stops",
      expect.objectContaining({ cache: "no-store", signal: expect.any(AbortSignal) }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "http://localhost:8080/api/v1/lines/line-2/stops",
      expect.objectContaining({ cache: "no-store", signal: expect.any(AbortSignal) }),
    );
  });

  it("distinguishes an empty line, a missing line, and an unavailable service", () => {
    const { rerender } = render(
      <LineStopsView lineId="line-empty" result={{ kind: "success", data: { lineId: "line-empty", stops: [] } }} />,
    );
    expect(screen.getByText("This line has no configured stops.")).toBeInTheDocument();

    rerender(<LineStopsView lineId="line-missing" result={{ kind: "not-found" }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Line line-missing was not found.");

    rerender(<LineStopsView lineId="line-1" result={{ kind: "unavailable" }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("temporarily unavailable");
  });
});
