import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HomePage from "../app/page";
import { getLines } from "../lib/core-api";

vi.mock("../lib/core-api", () => ({ getLines: vi.fn() }));

const getLinesMock = vi.mocked(getLines);

beforeEach(() => {
  getLinesMock.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("HomePage", () => {
  it("loads available lines from core and links to the selected line's stops", async () => {
    getLinesMock.mockResolvedValue({
      kind: "success",
      data: [{
        lineId: "line-1",
        designation: "Line 1",
        directions: [{ directionId: "outbound", originLabel: "A", destinationLabel: "B" }],
      }],
    });

    render(await HomePage());

    expect(getLinesMock).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("MetroIsJustABus");
    expect(screen.getByRole("heading", { name: "Available lines" })).toBeInTheDocument();
    // One action per line; the direction is chosen in the dialog or on the stops page (2026-12-01).
    expect(screen.getByRole("link", { name: "View stops for Line 1" })).toHaveAttribute("href", "/lines/line-1/stops");
  });

  it("shows the unavailable state when core cannot be reached", async () => {
    getLinesMock.mockResolvedValue({ kind: "unavailable" });

    render(await HomePage());

    expect(screen.getByRole("alert")).toHaveTextContent("temporarily unavailable");
  });
});
