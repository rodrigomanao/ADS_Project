import { getLineTimetable, getLines, isServiceDayType } from "../../../../lib/core-api";
import { getDisruptionEffects } from "../../../../lib/disruptions-api";
import { lisbonNow, serviceDayOf } from "../../../../lib/service-day";
import { LineTimetableView } from "../../../LineTimetableView";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ lineId: string }>;
  searchParams: Promise<{ directionId?: string; serviceDayType?: string }>;
};

export default async function LineTimetablePage({ params, searchParams }: Props) {
  const [{ lineId }, selection] = await Promise.all([params, searchParams]);
  // Disruptions apply to today's service only, and the timetable is of a category (004 A-06).
  const today = lisbonNow().date;
  const ofToday = Boolean(selection.directionId) && selection.serviceDayType === serviceDayOf(today);
  const [linesResult, timetableResult, effects] = await Promise.all([
    getLines(),
    selection.directionId && isServiceDayType(selection.serviceDayType)
      ? getLineTimetable(lineId, selection.directionId, selection.serviceDayType)
      : Promise.resolve(null),
    ofToday ? getDisruptionEffects(today) : Promise.resolve(undefined),
  ]);

  if (linesResult.kind !== "success") {
    return (
      <p role="alert">
        {linesResult.kind === "unavailable"
          ? "Network information is temporarily unavailable."
          : "Could not load network information."}
      </p>
    );
  }

  const line = linesResult.data.find((item) => item.lineId === lineId);
  if (!line) {
    return <p role="alert">Line {lineId} was not found.</p>;
  }

  const hasInvalidDayType =
    selection.serviceDayType !== undefined &&
    selection.serviceDayType !== "" &&
    !isServiceDayType(selection.serviceDayType);
  const result = hasInvalidDayType ? { kind: "error" as const } : timetableResult;

  return (
    <LineTimetableView
      line={line}
      directionId={selection.directionId}
      serviceDayType={selection.serviceDayType}
      result={result}
      effects={effects}
    />
  );
}
