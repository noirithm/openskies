import { aqiCategory } from "@shared/aqi";
import { clock, dayLabel, timeAgo } from "@/lib/format";
import type { GroundSummary } from "@shared/types";
import ConfidenceBadge from "./ConfidenceBadge";

const BASIS: Record<string, string> = {
  "station+forecast": "Station + forecast",
  "station+diurnal": "Station + daily pattern",
  "model-only": "Model only",
};

export default function ComparisonTable({ grounds, now }: { grounds: GroundSummary[]; now: number }) {
  return (
    <div data-lenis-prevent className="overflow-x-auto rounded-2xl border border-line bg-glass-strong">
      <table className="w-full min-w-[900px] text-left text-sm">
        <thead className="text-xs font-semibold text-mute">
          <tr>
            <th className="px-3 py-3">Place</th>
            <th className="px-3 py-3">Best window</th>
            <th className="px-3 py-3">Est. AQI</th>
            <th className="px-3 py-3">Confidence</th>
            <th className="px-3 py-3">Basis</th>
            <th className="px-3 py-3">Station used</th>
            <th className="px-3 py-3">Distance</th>
            <th className="px-3 py-3">Last reported</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--line)]">
          {grounds.map((g) => {
            const w = g.bestWindow;
            const cat = w ? aqiCategory(w.aqi) : null;
            const modelOnly = g.method === "model-only";
            return (
              <tr key={g.ground.id} className="align-top">
                <td className="px-3 py-3 font-semibold text-ink">{g.ground.name}</td>
                <td className="px-3 py-3 text-soft">
                  {w ? `${dayLabel(w.start, now)} ${clock(w.start)}–${clock(w.end)}` : "—"}
                </td>
                <td className="px-3 py-3">
                  {w && cat && (
                    <span className={`rounded-full px-2.5 py-0.5 font-semibold ${cat.cls}`}>
                      {w.aqi} · {cat.label}
                    </span>
                  )}
                </td>
                <td className="px-3 py-3">
                  <ConfidenceBadge level={w?.confidence ?? g.confidence} score={w?.confidenceScore ?? g.confidenceScore} />
                </td>
                <td className="px-3 py-3 text-xs text-soft">{BASIS[g.method]}</td>
                <td className="px-3 py-3 text-soft">{g.station.name}</td>
                <td className="px-3 py-3 text-soft">{g.station.distanceKm === null ? "no station in range" : `${g.station.distanceKm} km`}</td>
                <td className="px-3 py-3 text-soft">
                  {modelOnly ? "model run " : ""}
                  {timeAgo(g.station.ageMinutes)}
                  <span className="block text-xs text-mute">{clock(g.station.measuredAt)}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
