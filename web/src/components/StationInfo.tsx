import { clock, timeAgo } from "@/lib/format";
import type { EstimateMethod, GroundAssessment, PracticeWindow } from "@shared/types";

const SOURCE_LABEL: Record<string, string> = { openaq: "OpenAQ", mock: "simulated", model: "CAMS model" };
const METHOD_LABEL: Record<EstimateMethod, string> = {
  "station+forecast": "Station reading + model forecast",
  "station+diurnal": "Station reading + typical daily pattern",
  "model-only": "Model estimate only",
};

export default function StationInfo({ a, w }: { a: GroundAssessment; w?: PracticeWindow }) {
  const { station, nearest } = a;
  const method = w?.method ?? a.method;
  const score = w?.confidenceScore ?? a.confidenceScore;
  const forecastPenalty = w?.forecastPenalty ?? 0;
  const modelOnly = method === "model-only";
  const label = station.source ? SOURCE_LABEL[station.source] ?? station.source : null;
  const nearestKnown = nearest.distanceKm !== null && nearest.distanceKm <= 100;

  return (
    <div className="mt-3 rounded-2xl border border-line bg-glass-strong p-4 text-sm text-soft backdrop-blur-xl">
      <p>
        <span className="font-medium">{station.name}</span>
        {station.distanceKm !== null && <> · {station.distanceKm} km away</>} ·{" "}
        {modelOnly ? "model fetched" : "last reported"}{" "}
        <span className="font-medium">{timeAgo(station.ageMinutes)}</span> ({clock(station.measuredAt)})
        {label && (
          <span
            className={`ml-2 rounded-full px-2 py-0.5 text-xs ${
              station.source === "mock" || station.source === "model"
                ? "bg-glass text-caution ring-1 ring-inset ring-caution"
                : "bg-glass text-accent ring-1 ring-inset ring-accent"
            }`}
          >
            {label}
          </span>
        )}
      </p>
      <p className="mt-1 text-xs text-mute">Basis: {METHOD_LABEL[method]}</p>

      {modelOnly ? (
        <p className="mt-1 text-xs text-caution">
          No station within 30 km reports PM2.5 here
          {nearestKnown ? ` (nearest known: ${nearest.name}, ${nearest.distanceKm} km)` : ""}. This is a coarse
          model estimate, so confidence is capped at Low.
        </p>
      ) : (
        <>
          {!a.usedNearest && nearestKnown && (
            <p className="mt-1 text-xs text-caution">
              Nearest station is {nearest.name} ({nearest.distanceKm} km),{" "}
              {nearest.ageMinutes === null
                ? "which has no reading"
                : `last reported ${timeAgo(nearest.ageMinutes)}`}
              . A better-scoring station was used instead.
            </p>
          )}
          <p className="mt-1 text-xs text-mute">
            Confidence {score} = 100 − {a.distancePenalty} (distance) − {a.agePenalty} (data age) −{" "}
            {forecastPenalty} (forecast)
          </p>
        </>
      )}
    </div>
  );
}
