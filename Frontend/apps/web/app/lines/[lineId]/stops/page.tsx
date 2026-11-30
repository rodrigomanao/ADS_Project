import Link from "next/link";
import { getLineStops } from "../../../../lib/core-api";
import { LineStopsView } from "../../../LineStopsView";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ lineId: string }>;
};

export default async function LineStopsPage({ params }: Props) {
  const { lineId } = await params;
  const result = await getLineStops(lineId);

  return (
    <>
      <Link href="/">Back to available lines</Link>
      <LineStopsView lineId={lineId} result={result} />
    </>
  );
}
