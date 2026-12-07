import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TicketPicker } from "../app/ui/TicketPicker";

// 2026-12-07, @rodrigomanao: the passenger's tickets as cards, the same tickets as one card with their number.
describe("ticket picker", () => {
  const tickets = [
    { id: "s1", name: "Single ticket", expiresAt: null, ticketType: "SINGLE" as const },
    { id: "s2", name: "Single ticket", expiresAt: null, ticketType: "SINGLE" as const },
    { id: "s3", name: "Single ticket", expiresAt: null, ticketType: "SINGLE" as const },
    { id: "p1", name: "24-hour pass", expiresAt: "2026-12-08T10:00:00Z", ticketType: "PASS_24H" as const },
  ];

  it("shows the same tickets as one card with their number, and a pass with its validity", () => {
    render(<TicketPicker label="Ticket" tickets={tickets} value="s1" onChange={() => {}} />);
    const group = screen.getByRole("radiogroup", { name: "Ticket" });
    const radios = within(group).getAllByRole("radio");
    expect(radios).toHaveLength(2);
    expect(within(group).getByRole("radio", { name: /Single ticket.*Ready to use/ })).toBeChecked();
    expect(screen.getByLabelText("3 tickets")).toHaveTextContent("×3");
    expect(within(group).getByRole("radio", { name: /24-hour pass.*Valid until/ })).not.toBeChecked();
  });

  it("puts tickets of one name on one card, and uses the one that runs out first", () => {
    const onChange = vi.fn();
    const singles = [
      { id: "late", name: "Single ticket", expiresAt: "2027-01-03T22:41:30Z" },
      { id: "early", name: "Single ticket", expiresAt: "2027-01-03T22:41:05Z" },
    ];
    render(<TicketPicker label="Ticket" tickets={[...singles, tickets[3]]} value="p1" onChange={onChange} />);
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    fireEvent.click(screen.getByRole("radio", { name: /Single ticket/ }));
    expect(onChange).toHaveBeenCalledWith("early");
  });

  it("chooses the first ticket of a card", () => {
    const onChange = vi.fn();
    render(<TicketPicker label="Ticket" tickets={tickets} value="p1" onChange={onChange} />);
    fireEvent.click(screen.getByRole("radio", { name: /Single ticket/ }));
    expect(onChange).toHaveBeenCalledWith("s1");
  });
});
