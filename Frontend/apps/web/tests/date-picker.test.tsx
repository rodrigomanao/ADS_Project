// The date field of the staff occupancy board (feature 008; request of 2026-12-02: no browser date picker).
import { fireEvent, render, screen, within } from "@testing-library/react";
import DatePicker from "../app/ui/DatePicker";

function setup(value = "2026-12-02") {
  const onChange = vi.fn();
  render(<DatePicker label="Day" value={value} today="2026-12-02" onChange={onChange} />);
  return onChange;
}

describe("DatePicker", () => {
  it("shows the chosen day and marks today", () => {
    setup();

    const button = screen.getByRole("button", { name: /day.*wed, 2 dec 2026/i });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveTextContent("Today");
  });

  it("opens a month calendar starting on Monday and chooses a day", () => {
    const onChange = setup();

    fireEvent.click(screen.getByRole("button", { name: /day/i }));

    expect(screen.getByRole("dialog", { name: "Choose day" })).toBeInTheDocument();
    expect(screen.getByText("December 2026")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Wednesday, 2 December 2026" })).toHaveAttribute("aria-current", "date");
    expect(screen.getByRole("button", { name: "Wednesday, 2 December 2026" })).toHaveFocus();
    // December 2026 starts on a Tuesday, so the grid starts on Monday 30 November.
    const calendar = within(screen.getByRole("dialog", { name: "Choose day" }));
    expect(calendar.getAllByRole("button", { name: /day, \d+ \w+ \d{4}$/ })[0]).toHaveAccessibleName(
      "Monday, 30 November 2026",
    );

    fireEvent.click(screen.getByRole("button", { name: "Friday, 25 December 2026" }));

    expect(onChange).toHaveBeenCalledWith("2026-12-25");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("moves by day, week and month with the keyboard, and closes with Escape", () => {
    const onChange = setup();
    fireEvent.click(screen.getByRole("button", { name: /day/i }));

    fireEvent.keyDown(screen.getByRole("button", { name: "Wednesday, 2 December 2026" }), { key: "ArrowDown" });
    expect(screen.getByRole("button", { name: "Wednesday, 9 December 2026" })).toHaveFocus();
    fireEvent.keyDown(document.activeElement as Element, { key: "PageDown" });
    expect(screen.getByText("January 2027")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Saturday, 9 January 2027" })).toHaveFocus();
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("offers yesterday as a shortcut", () => {
    const onChange = setup("2026-11-20");
    fireEvent.click(screen.getByRole("button", { name: /day/i }));

    fireEvent.click(screen.getByRole("button", { name: "Yesterday" }));

    expect(onChange).toHaveBeenCalledWith("2026-12-01");
  });
});
