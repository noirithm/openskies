"use client";

import { aqiCategory, verdictFor } from "@shared/aqi";
import { clock, dayLabel, timeAgo } from "@/lib/format";
import { getDirectionsUrl, viewOnMapsUrl } from "@/lib/maps";
import type { GroundSummary } from "@shared/types";
import ConfidenceBadge from "./ConfidenceBadge";
import StationInfo from "./StationInfo";
import { useInView } from "./Reveal";

const CHIP = {
  Go: "text-go ring-go",
  Caution: "text-caution ring-caution",
  "No-go": "text-nogo ring-nogo",
} as const;
const BAR = { Go: "bg-go", Caution: "bg-caution", "No-go": "bg-nogo" } as const;
const NUM = { Go: "text-go", Caution: "text-caution", "No-go": "text-nogo" } as const;

// A 24-hour "skyline": taller bar = higher AQI, colour = verdict. Grows in when scrolled into view.
function HourStrip({ hourly }: { hourly: GroundSummary["hourly"] }) {
  if (hourly.length === 0) return null;
  const mid = hourly[Math.floor(hourly.length / 2)];
  return (
    <div className="mt-6">
      <div className="flex h-16 items-end gap-[3px] sm:h-20">
        {hourly.map((h, i) => (
          <div
            key={h.t}
            title={`${clock(h.t)}: AQI ${h.aqi}`}
            style={{ height: `${28 + (Math.min(h.aqi, 400) / 400) * 72}%`, ["--i" as string]: i }}
            className={`ribbon-bar flex-1 rounded-t-[5px] ${BAR[verdictFor(h.aqi).label]}`}
          />
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-mute">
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
  isFav,
  onToggleFav,
}: {
  g: GroundSummary;
  now: number;
  selected: boolean;
  onSelect: () => void;
  isFav: boolean;
  onToggleFav: () => void;
}) {
  const v = verdictFor(g.nowAqi);
  const cat = aqiCategory(g.nowAqi);
  const w = g.bestWindow;
  const wv = w ? verdictFor(w.aqi) : null;
  const modelOnly = g.method === "model-only";
  const inView = useInView<HTMLLIElement>(0.12);

  return (
    <li ref={inView} id={`card-${g.ground.id}`} onClick={onSelect} data-selected={selected} className="row">
      <div className="grid grid-cols-[auto_1fr] items-start gap-x-4 gap-y-1 sm:grid-cols-[3.25rem_1fr_auto] sm:gap-x-6">
        <span className="rank-index numeral pt-2 text-sm text-mute sm:pt-3" aria-hidden="true" />

        <div className="min-w-0">
          <p className="display-tight truncate text-2xl font-medium text-ink sm:text-4xl">{g.ground.name}</p>
          <p className="mt-1 text-sm text-mute">
            {g.ground.distanceKm !== undefined && `${g.ground.distanceKm} km away`}
            {g.ground.sport && ` · ${g.ground.sport}`}
            {g.ground.area && ` · ${g.ground.area}`}
          </p>
        </div>

        <div className="col-span-2 flex items-end justify-between gap-4 sm:col-span-1 sm:block sm:text-right">
          <div className={`numeral text-6xl font-light leading-[0.85] sm:text-7xl ${NUM[v.label]}`}>{g.nowAqi}</div>
          <span
            className={`mt-0 inline-flex shrink-0 items-center rounded-full bg-glass-strong px-3 py-1 text-sm font-semibold ring-1 ring-inset sm:mt-3 ${CHIP[v.label]}`}
          >
            {v.label}
          </span>
        </div>
      </div>

      <div className="mt-5 sm:pl-[calc(3.25rem+1.5rem)]">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-3 py-1 text-sm font-semibold ${cat.cls}`}>
            Now: AQI {g.nowAqi} · {cat.label}
          </span>
          <ConfidenceBadge level={g.confidence} score={g.confidenceScore} />
        </div>
        <p className="mt-3 max-w-xl text-base text-soft">{v.advice}</p>

        <HourStrip hourly={g.hourly} />
        <p className="mt-1 text-xs text-mute">
          Next 24 hours: green = go, amber = caution, red = no-go. Taller bars mean a higher AQI.
        </p>

        {w && wv && (
          <p className="mt-5 text-base text-ink">
            <span className="font-semibold">Best time to play:</span> {dayLabel(w.start, now)} {clock(w.start)}–
            {clock(w.end)} · AQI {w.aqi} ·{" "}
            <span className={`rounded-full bg-glass-strong px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${CHIP[wv.label]}`}>
              {wv.label}
            </span>
          </p>
        )}

        <p className="mt-3 text-sm text-mute">
          {modelOnly
            ? `Model estimate (no station within 30 km) · model run ${timeAgo(g.station.ageMinutes)}`
            : `${g.station.name} · ${g.station.distanceKm} km away · last reported ${timeAgo(g.station.ageMinutes)} (${clock(g.station.measuredAt)})`}
        </p>

        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
          <button
            type="button"
            aria-pressed={isFav}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFav();
            }}
            className="text-accent"
          >
            {isFav ? "★ Saved" : "☆ Save"}
          </button>
          <a
            href={viewOnMapsUrl(g.ground.lat, g.ground.lon)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-300 hover:decoration-current"
          >
            View on Maps
          </a>
          <a
            href={getDirectionsUrl(g.ground.lat, g.ground.lon)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-300 hover:decoration-current"
          >
            Get Directions
          </a>
        </div>

        <details className="mt-3">
          <summary className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-accent">
            How sure are we?
            <svg className="chev h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="m5 8 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </summary>
          <div className="details-body">
            <StationInfo a={g} w={w ?? undefined} />
          </div>
        </details>
      </div>
    </li>
  );
}
