import { aqiCategory, verdictFor } from "@shared/aqi";
import { clock, dayLabel } from "@/lib/format";
import type { GroundSummary, PracticeWindow } from "@shared/types";
import ConfidenceBadge from "./ConfidenceBadge";
import StationInfo from "./StationInfo";

export default function WindowCard({
  w,
  summary,
  now,
}: {
  w: PracticeWindow;
  summary: GroundSummary;
  now: number;
}) {
  const cat = aqiCategory(w.aqi);
  const verdict = verdictFor(w.aqi);
  return (
    <li className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white">
            {w.rank}
          </span>
          <div>
            <p className="font-semibold text-slate-900">{w.groundName}</p>
            <p className="text-sm text-slate-600">
              {dayLabel(w.start, now)}, {clock(w.start)} – {clock(w.end)} IST
            </p>
          </div>
        </div>
        <ConfidenceBadge level={w.confidence} score={w.confidenceScore} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className={`rounded-md px-2 py-1 text-xs font-bold uppercase tracking-wide ${verdict.cls}`}>
          {verdict.label}
        </span>
        <span className={`rounded-md px-2 py-1 text-sm font-semibold ${cat.cls}`}>
          Est. AQI {w.aqi} · {cat.label}
        </span>
        <span className="text-xs text-slate-500">risk-adjusted score {w.riskAdjustedAqi}</span>
      </div>
      <p className="mt-2 text-sm text-slate-700">{verdict.advice}</p>

      <StationInfo a={summary} w={w} />
    </li>
  );
}
