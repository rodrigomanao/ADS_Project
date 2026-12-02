import type { CoreResult, NetworkLine, ServiceDayType, TimetableData } from "../lib/core-api";

type Props = {
  line: NetworkLine;
  directionId?: string;
  serviceDayType?: string;
  result: CoreResult<TimetableData> | null;
};

const SERVICE_DAYS: { value: ServiceDayType; label: string }[] = [
  { value: "WEEKDAY", label: "Weekday" },
  { value: "SATURDAY", label: "Saturday" },
  { value: "SUNDAY_OR_HOLIDAY", label: "Sunday or holiday" },
];

export function LineTimetableView({ line, directionId, serviceDayType, result }: Props) {
  const selectedServiceDay = SERVICE_DAYS.some((item) => item.value === serviceDayType) ? serviceDayType : "";

  return (
    <section aria-labelledby="line-timetable-heading">
      <h1 id="line-timetable-heading">Timetable for {line.designation}</h1>
      <form method="get" action={`/lines/${encodeURIComponent(line.lineId)}/timetables`}>
        <label>
          Direction
          <select name="directionId" defaultValue={directionId ?? ""} required>
            <option value="" disabled>
              Choose a direction
            </option>
            {line.directions.map((direction) => (
              <option key={direction.directionId} value={direction.directionId}>
                {direction.originLabel} to {direction.destinationLabel}
              </option>
            ))}
          </select>
        </label>
        <label>
          Service day
          <select name="serviceDayType" defaultValue={selectedServiceDay} required>
            <option value="" disabled>
              Choose a service day
            </option>
            {SERVICE_DAYS.map((day) => (
              <option key={day.value} value={day.value}>
                {day.label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={line.directions.length === 0}>
          Show timetable
        </button>
      </form>

      {line.directions.length === 0 && <p>No directions are currently available.</p>}
      {result?.kind === "not-found" && <p role="alert">Line or direction was not found.</p>}
      {result?.kind === "unavailable" && <p role="alert">Timetable information is temporarily unavailable.</p>}
      {result?.kind === "error" && <p role="alert">Could not load the selected timetable.</p>}
      {result?.kind === "success" && result.data.trips.length === 0 && (
        <p>No service is published for the selected direction and service-day category.</p>
      )}
      {result?.kind === "success" && result.data.trips.length > 0 && (
        <div aria-live="polite">
          {result.data.source && (
            <p>
              Source:{" "}
              {result.data.source.url ? (
                <a href={result.data.source.url} target="_blank" rel="noreferrer">
                  {result.data.source.documentName}
                </a>
              ) : (
                result.data.source.documentName
              )}
            </p>
          )}
          <ol aria-label="Scheduled trips">
            {result.data.trips.map((trip) => (
              <li key={trip.tripId}>
                <h2>Trip {trip.tripId}</h2>
                <ol>
                  {trip.stops.map((stop) => (
                    <li key={stop.stopId}>
                      {stop.name}: {stop.scheduledTime}
                      {stop.dayOffset > 0 && ` (+${stop.dayOffset} day${stop.dayOffset === 1 ? "" : "s"})`}
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
