import Link from "next/link";
import { stopMark, type Effects } from "../lib/disruption-effects";
import { ServiceChangesUnknown, StopNotServed } from "./ui/DisruptionMarks";
import type { CoreResult, DirectionalLineStops, NetworkDirection, NetworkLine } from "../lib/core-api";

type Props = {
  line: NetworkLine;
  direction: NetworkDirection;
  result: CoreResult<DirectionalLineStops>;
  /** What disruptions change today; `null` when unknown. */
  effects?: Effects | null;
};

export function LineStopsView({ line, direction, result, effects }: Props) {
  if (result.kind === "not-found") {
    return <p role="alert">Line or direction was not found.</p>;
  }
  if (result.kind === "unavailable") {
    return <p role="alert">Stops for {line.designation} are temporarily unavailable.</p>;
  }
  if (result.kind !== "success") {
    return <p role="alert">Could not load stops for {line.designation}.</p>;
  }
  if (result.data.stops.length === 0) {
    return <p>This direction has no configured stops.</p>;
  }

  return (
    <section aria-labelledby="line-stops-heading">
      <h1 id="line-stops-heading">Stops for {line.designation}</h1>
      <p>
        {direction.originLabel} to {direction.destinationLabel}
      </p>
      <Link href={`/lines/${encodeURIComponent(line.lineId)}/timetables?directionId=${encodeURIComponent(direction.directionId)}`}>
        View timetable
      </Link>
      {effects === null && <ServiceChangesUnknown />}
      <ol>
        {result.data.stops.map((stop) => (
          <li key={stop.stopId}>
            {stop.name}
            <StopNotServed mark={stopMark(effects, line.lineId, stop.stopId)} />
          </li>
        ))}
      </ol>
    </section>
  );
}
