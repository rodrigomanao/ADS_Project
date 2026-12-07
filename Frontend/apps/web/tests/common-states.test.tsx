import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PageError from "../app/error";
import Loading from "../app/loading";
import NotFound from "../app/not-found";

// 010: the common states every page shares (RNF-03, RNF-18).
describe("common states", () => {
  it("says a missing page does not exist and offers ways on", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { level: 1, name: "This stop is not on the map" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to the network map" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "See the timetables" })).toHaveAttribute("href", "/timetables");
  });

  it("says a page failed, offers to try again and shows the reference but never the message", () => {
    const reset = vi.fn();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = Object.assign(new Error("connect ECONNREFUSED 10.0.0.5:8080"), { digest: "123456789" });
    render(<PageError error={error} reset={reset} />);
    expect(screen.getByRole("heading", { level: 1, name: "Something went wrong" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Reference: 123456789");
    expect(screen.queryByText(/ECONNREFUSED/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledOnce();
    spy.mockRestore();
  });

  it("announces loading", () => {
    render(<Loading />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
  });
});
