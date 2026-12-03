import Link from "next/link";
import { getLineStops, getLineStopsWithoutDirection, getLines, type CoreResult, type LineStops } from "../../../../lib/core-api";
import { stopMark, type Effects } from "../../../../lib/disruption-effects";
import { getDisruptionEffects } from "../../../../lib/disruptions-api";
import { lisbonNow } from "../../../../lib/service-day";
import { ServiceChangesUnknown, StopNotServed } from "../../../ui/DisruptionMarks";
import { LineStopsView } from "../../../LineStopsView";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ lineId: string }>;
  searchParams: Promise<{ directionId?: string }>;
};

export default async function LineStopsPage({ params, searchParams }: Props) {
  const [{ lineId }, { directionId }] = await Promise.all([params, searchParams]);
  const [linesResult, stopsResult, effects] = await Promise.all([
    getLines(),
    directionId ? getLineStops(lineId, directionId) : Promise.resolve(null),
    getDisruptionEffects(lisbonNow().date),
  ]);
  // A line without directions (none are seeded until 003 T009) shows its whole-line stops from v1.
  const withoutDirections =
    !directionId && linesResult.kind === "success" && linesResult.data.find((item) => item.lineId === lineId)?.directions.length === 0;
  const wholeLine = withoutDirections ? await getLineStopsWithoutDirection(lineId) : null;

  return (
    <>
      <Link href="/">Back to available lines</Link>
      {linesResult.kind === "success" ? (
        (() => {
          const line = linesResult.data.find((item) => item.lineId === lineId);
          if (!line) return <p role="alert">Line {lineId} was not found.</p>;
          if (!directionId && wholeLine) return <WholeLineStops designation={line.designation} result={wholeLine} effects={effects} />;
          if (!directionId) {
            return (
              <section aria-labelledby="direction-selection-heading">
                <h1 id="direction-selection-heading">Choose a direction for {line.designation}</h1>
                {line.directions.length > 0 ? (
                  <ul>
                    {line.directions.map((direction) => (
                      <li key={direction.directionId}>
                        <Link
                          href={`/lines/${encodeURIComponent(lineId)}/stops?directionId=${encodeURIComponent(direction.directionId)}`}
                        >
                          {direction.originLabel} to {direction.destinationLabel}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No directions are currently available.</p>
                )}
              </section>
            );
          }
          const direction = line.directions.find((item) => item.directionId === directionId);
          if (!direction) return <p role="alert">Direction {directionId} was not found.</p>;
          return <LineStopsView line={line} direction={direction} result={stopsResult ?? { kind: "error" }} effects={effects} />;
        })()
      ) : (
        <p role="alert">
          {linesResult.kind === "unavailable"
            ? "Network information is temporarily unavailable."
            : "Could not load network information."}
        </p>
      )}
    </>
  );
}

function WholeLineStops({
  designation,
  result,
  effects,
}: {
  designation: string;
  result: CoreResult<LineStops>;
  effects: Effects | null;
}) {
  if (result.kind === "unavailable") return <p role="alert">Stops for {designation} are temporarily unavailable.</p>;
  if (result.kind !== "success") return <p role="alert">Could not load stops for {designation}.</p>;
  if (result.data.stops.length === 0) return <p>This line has no configured stops.</p>;
  return (
    <section aria-labelledby="line-stops-heading">
      <h1 id="line-stops-heading">Stops for {designation}</h1>
      {effects === null && <ServiceChangesUnknown />}
      <ol>
        {result.data.stops.map((stop) => (
          <li key={stop.stopId}>
            {stop.name}
            <StopNotServed mark={stopMark(effects, result.data.lineId, stop.stopId)} />
          </li>
        ))}
      </ol>
    </section>
  );
}
