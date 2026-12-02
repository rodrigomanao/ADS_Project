// The map's stop card leads to the timetables before any stop is chosen (feature 003; request of 2026-12-02).
import { render, screen } from "@testing-library/react";
import NetworkMapSection from "../app/NetworkMapSection";

describe("Network map card", () => {
  it("offers the timetables while no stop is selected", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    render(<NetworkMapSection />);

    expect(screen.getByRole("link", { name: /see timetables/i })).toHaveAttribute("href", "/timetables");
    vi.unstubAllGlobals();
  });
});
