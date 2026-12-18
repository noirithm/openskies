import { clock, timeAgo } from "@/lib/format";
import type { GroundAssessment } from "@shared/types";

export default function StationInfo({ a }: { a: GroundAssessment }) {
  const { station, nearest } = a;
  return (
    <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
      <p>
        <span className="font-medium">{station.name}</span> · {station.distanceKm} km away · last
        reported <span className="font-medium">{timeAgo(station.ageMinutes)}</span> (
        {clock(station.measuredAt)})
      </p>
      {!a.usedNearest && (
        <p className="mt-1 text-xs text-amber-700">
          Nearest station is {nearest.name} ({nearest.distanceKm} km),{" "}
          {nearest.ageMinutes === null
            ? "which has no reading"
            : `last reported ${timeAgo(nearest.ageMinutes)}`}
          . A better-scoring station was used instead.
        </p>
      )}
      <p className="mt-1 text-xs text-slate-500">
        Confidence {a.confidenceScore} = 100 − {a.distancePenalty} (distance) − {a.agePenalty} (data age)
      </p>
    </div>
  );
}
