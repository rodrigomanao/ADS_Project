import type { CoreResult, LineStop } from "../lib/core-api";

type Props = {
  lineId: string;
  result: CoreResult<{ lineId: string; stops: LineStop[] }>;
};

export function LineStopsView({ lineId, result }: Props) {
  if (result.kind === "not-found") {
    return <p role="alert">Line {lineId} was not found.</p>;
  }
  if (result.kind === "unavailable") {
    return <p role="alert">Stops for line {lineId} are temporarily unavailable.</p>;
  }
  if (result.kind !== "success") {
    return <p role="alert">Could not load stops for line {lineId}.</p>;
  }
  if (result.data.stops.length === 0) {
    return <p>This line has no configured stops.</p>;
  }

  return (
    <section aria-labelledby="line-stops-heading">
      <h1 id="line-stops-heading">Stops for line {lineId}</h1>
      <ol>
        {result.data.stops.map((stop) => (
          <li key={stop.stopId}>{stop.name}</li>
        ))}
      </ol>
    </section>
  );
}
