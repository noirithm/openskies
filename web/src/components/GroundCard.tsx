"use client";

import { aqiCategory, verdictFor } from "@shared/aqi";
import { clock, dayLabel, timeAgo } from "@/lib/format";
import type { GroundSummary } from "@shared/types";
import ConfidenceBadge from "./ConfidenceBadge";
import StationInfo from "./StationInfo";

const CHIP = { Go: "bg-emerald-600", Caution: "bg-amber-500", "No-go": "bg-red-600" } as const;
const BAR = { Go: "bg-emerald-500", Caution: "bg-amber-400", "No-go": "bg-red-500" } as const;

function HourStrip({ hourly }: { hourly: GroundSummary["hourly"] }) {
  if (hourly.length === 0) return null;
  const mid = hourly[Math.floor(hourly.length / 2)];
  return (
    <div className="mt-3">
      <div className="flex gap-0.5">
        {hourly.map((h) => (
          <div
            key={h.t}
            title={`${clock(h.t)}: AQI ${h.aqi}`}
            className={`h-6 flex-1 rounded-sm ${BAR[verdictFor(h.aqi).label]}`}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-slate-400">
        <span>{clock(hourly[0].t)}</span>
        <span>{clock(mid.t)}</span>
        <span>{clock(hourly[hourly.length - 1].t)}</span>
      </div>
    </div>
  );
}

export default function GroundCard({
  g,
  now,
  selected,
  onSelect,
}: {
  g: GroundSummary;
  now: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const v = verdictFor(g.nowAqi);
  const cat = aqiCategory(g.nowAqi);
  const w = g.bestWindow;
  const wv = w ? verdictFor(w.aqi) : null;
  const modelOnly = g.method === "model-only";

  return (
    <li
      id={`card-${g.ground.id}`}
      onClick={onSelect}
      className={`rounded-xl border bg-white p-4 shadow-sm ${
        selected ? "border-sky-500 ring-2 ring-sky-300" : "border-slate-200"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold text-slate-900">{g.ground.name}</p>
          <p className="text-xs text-slate-500">
            {g.ground.distanceKm !== undefined && `${g.ground.distanceKm} km away`}
            {g.ground.sport && ` · ${g.ground.sport}`}
            {g.ground.area && ` · ${g.ground.area}`}
          </p>
        </div>
        <span className={`shrink-0 rounded-md px-2.5 py-1 text-sm font-bold uppercase tracking-wide text-white ${CHIP[v.label]}`}>
          {v.label}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className={`rounded-md px-2 py-1 text-sm font-semibold ${cat.cls}`}>
          Now: AQI {g.nowAqi} · {cat.label}
        </span>
        <ConfidenceBadge level={g.confidence} score={g.confidenceScore} />
      </div>
      <p className="mt-1 text-sm text-slate-700">{v.advice}</p>

      <HourStrip hourly={g.hourly} />
      <p className="mt-1 text-[11px] text-slate-400">Next 24 hours: green = go, amber = caution, red = no-go</p>

      {w && wv && (
        <p className="mt-2 text-sm text-slate-800">
          <span className="font-medium">Best time to play:</span> {dayLabel(w.start, now)} {clock(w.start)}–
          {clock(w.end)} · AQI {w.aqi} ·{" "}
          <span className={`rounded px-1.5 py-0.5 text-xs font-bold uppercase text-white ${CHIP[wv.label]}`}>{wv.label}</span>
        </p>
      )}

      <p className="mt-2 text-xs text-slate-500">
        {modelOnly
          ? `Model estimate (no station within 30 km) · model run ${timeAgo(g.station.ageMinutes)}`
          : `${g.station.name} · ${g.station.distanceKm} km away · last reported ${timeAgo(g.station.ageMinutes)} (${clock(g.station.measuredAt)})`}
      </p>

      <details className="mt-1">
        <summary className="cursor-pointer text-xs font-medium text-sky-700">How sure are we?</summary>
        <StationInfo a={g} w={w ?? undefined} />
      </details>
    </li>
  );
}
