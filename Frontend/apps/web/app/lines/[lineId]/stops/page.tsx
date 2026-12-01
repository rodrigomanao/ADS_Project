import Link from "next/link";
import { getLineStops, getLines } from "../../../../lib/core-api";
import { LineStopsView } from "../../../LineStopsView";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ lineId: string }>;
  searchParams: Promise<{ directionId?: string }>;
};

export default async function LineStopsPage({ params, searchParams }: Props) {
  const [{ lineId }, { directionId }] = await Promise.all([params, searchParams]);
  const [linesResult, stopsResult] = await Promise.all([
    getLines(),
    directionId ? getLineStops(lineId, directionId) : Promise.resolve(null),
  ]);

  return (
    <>
      <Link href="/">Back to available lines</Link>
      {linesResult.kind === "success" ? (
        (() => {
          const line = linesResult.data.find((item) => item.lineId === lineId);
          if (!line) return <p role="alert">Line {lineId} was not found.</p>;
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
          return <LineStopsView line={line} direction={direction} result={stopsResult ?? { kind: "error" }} />;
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
