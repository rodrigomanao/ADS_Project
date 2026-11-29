import Link from "next/link";
import type { CoreResult, NetworkLine } from "../lib/core-api";

type Props = {
  result: CoreResult<NetworkLine[]>;
};

export function AvailableLines({ result }: Props) {
  if (result.kind !== "success" || result.data.length === 0) {
    const message =
      result.kind === "unavailable"
        ? "Line information is temporarily unavailable."
        : result.kind === "success"
          ? "No lines are currently available."
          : "Could not load the available lines.";

    return (
      <section className="network-lines" aria-labelledby="available-lines-heading">
        <h2 className="network-lines__title" id="available-lines-heading">
          Available lines
        </h2>
        {result.kind === "success" ? (
          <p className="network-lines__state">{message}</p>
        ) : (
          <p className="network-lines__state" role="alert">
            {message}
          </p>
        )}
      </section>
    );
  }

  return (
    <section className="network-lines" aria-labelledby="available-lines-heading">
      <h2 className="network-lines__title" id="available-lines-heading">
        Available lines
      </h2>
      <ul className="network-lines__list">
        {result.data.map((line) => (
          <li key={line.lineId}>
            <article className="glass glass--card network-lines__card">
              <h3>{line.designation}</h3>
              <Link
                aria-label={`View stops for ${line.designation}`}
                className="btn btn--outline"
                href={`/lines/${encodeURIComponent(line.lineId)}/stops`}
              >
                View stops
              </Link>
            </article>
          </li>
        ))}
      </ul>
    </section>
  );
}
