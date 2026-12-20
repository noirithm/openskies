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
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full min-w-[900px] text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2">Place</th>
            <th className="px-3 py-2">Best window</th>
            <th className="px-3 py-2">Est. AQI</th>
            <th className="px-3 py-2">Confidence</th>
            <th className="px-3 py-2">Basis</th>
            <th className="px-3 py-2">Station used</th>
            <th className="px-3 py-2">Distance</th>
            <th className="px-3 py-2">Last reported</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {grounds.map((g) => {
            const w = g.bestWindow;
            const cat = w ? aqiCategory(w.aqi) : null;
            const modelOnly = g.method === "model-only";
            return (
              <tr key={g.ground.id} className="align-top">
                <td className="px-3 py-3 font-medium text-slate-900">{g.ground.name}</td>
                <td className="px-3 py-3">
                  {w ? `${dayLabel(w.start, now)} ${clock(w.start)}–${clock(w.end)}` : "—"}
                </td>
                <td className="px-3 py-3">
                  {w && cat && (
                    <span className={`rounded-md px-2 py-0.5 font-semibold ${cat.cls}`}>
                      {w.aqi} · {cat.label}
                    </span>
                  )}
                </td>
                <td className="px-3 py-3">
                  <ConfidenceBadge level={w?.confidence ?? g.confidence} score={w?.confidenceScore ?? g.confidenceScore} />
                </td>
                <td className="px-3 py-3 text-xs text-slate-600">{BASIS[g.method]}</td>
                <td className="px-3 py-3">{g.station.name}</td>
                <td className="px-3 py-3">{g.station.distanceKm === null ? "no station in range" : `${g.station.distanceKm} km`}</td>
                <td className="px-3 py-3">
                  {modelOnly ? "model run " : ""}
                  {timeAgo(g.station.ageMinutes)}
                  <span className="block text-xs text-slate-500">{clock(g.station.measuredAt)}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
