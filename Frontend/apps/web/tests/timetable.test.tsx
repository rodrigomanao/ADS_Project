import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LineTimetableView } from "../app/LineTimetableView";

afterEach(cleanup);

const line = {
  lineId: "line-1",
  designation: "República to Serpins",
  directions: [
    { directionId: "outbound", originLabel: "República", destinationLabel: "Serpins" },
    { directionId: "inbound", originLabel: "Serpins", destinationLabel: "República" },
  ],
};

describe("passenger timetable view", () => {
  it("offers direction and service-day selections and clearly labels synthetic trip times", () => {
    render(
      <LineTimetableView
        line={line}
        directionId="outbound"
        serviceDayType="WEEKDAY"
        result={{
          kind: "success",
          data: {
            lineId: "line-1",
            directionId: "outbound",
            serviceDayType: "WEEKDAY",
            source: { documentName: "Synthetic test data (not official)", url: "https://example.test/synthetic-timetable" },
            trips: [{
              tripId: "trip-1",
              stops: [
                { stopId: "stop-a", name: "República", scheduledTime: "23:50", dayOffset: 0 },
                { stopId: "stop-b", name: "Serpins", scheduledTime: "00:10", dayOffset: 1 },
              ],
            }],
          },
        }}
      />,
    );

    expect(screen.getByLabelText("Direction")).toHaveValue("outbound");
    expect(screen.getByLabelText("Service day")).toHaveValue("WEEKDAY");
    expect(screen.getByRole("link", { name: "Synthetic test data (not official)" })).toHaveAttribute(
      "href",
      "https://example.test/synthetic-timetable",
    );
    expect(screen.getByText("República: 23:50")).toBeInTheDocument();
    expect(screen.getByText("Serpins: 00:10 (+1 day)")).toBeInTheDocument();
  });

  it("clearly reports a valid selection with no published trips", () => {
    render(
      <LineTimetableView
        line={line}
        directionId="outbound"
        serviceDayType="SUNDAY_OR_HOLIDAY"
        result={{
          kind: "success",
          data: {
            lineId: "line-1",
            directionId: "outbound",
            serviceDayType: "SUNDAY_OR_HOLIDAY",
            trips: [],
          },
        }}
      />,
    );

    expect(screen.getByText("No service is published for the selected direction and service-day category."))
      .toBeInTheDocument();
  });

  it("shows timetable unavailability separately from no service", () => {
    render(<LineTimetableView line={line} result={{ kind: "unavailable" }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("temporarily unavailable");
  });
});
