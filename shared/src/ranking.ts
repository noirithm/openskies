import { aqiCategory, pm25ToAqi } from "./aqi";
import {
  MAX_STATION_RADIUS_KM,
  MODEL_ONLY_SCORE,
  forecastPenalty,
  levelFromScore,
  scoreConfidence,
} from "./confidence";
import { forecastAt, type Forecast } from "./forecast";
import { haversineKm } from "./geo";
import type {
  EstimateMethod,
  Ground,
  GroundAssessment,
  GroundSummary,
  PracticeWindow,
  RankingResponse,
  Reading,
  Station,
} from "./types";

export type ForecastLookup = (lat: number, lon: number) => Forecast | null | undefined;

const HOUR = 3_600_000;
const IST_OFFSET = 19_800_000; // UTC+5:30
const WINDOW_HOURS = 2;
const FIRST_START_HOUR = 6; // practice starts 6:00 .. 17:00 IST
const LAST_START_HOUR = 17;
const RISK_WEIGHT = 0.8; // how hard low confidence pushes a window down the ranking
const RATIO_MIN = 0.3; // station-vs-model correction limits
const RATIO_MAX = 4;
const MODEL_FLOOR = 5; // ug/m3, avoids dividing by ~0

// Fallback only: typical winter-smog daily shape for Delhi (relative PM2.5 by IST hour).
const DIURNAL = [
  1.18, 1.2, 1.22, 1.24, 1.26, 1.26, 1.24, 1.2, 1.12, 1.0, 0.88, 0.8,
  0.74, 0.7, 0.68, 0.68, 0.74, 0.86, 1.0, 1.1, 1.15, 1.17, 1.18, 1.18,
];

const istHour = (ms: number) => new Date(ms + IST_OFFSET).getUTCHours();
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const round1 = (n: number) => Math.round(n * 10) / 10;

export function assessGround(
  ground: Ground,
  stations: Station[],
  readings: Reading[],
  now: number,
  forecast?: Forecast | null
): GroundAssessment | null {
  const latest = new Map<string, Reading>();
  for (const r of readings) {
    const cur = latest.get(r.stationId);
    if (!cur || r.measuredAt > cur.measuredAt) latest.set(r.stationId, r);
  }

  const byDistance = stations
    .map((s) => ({ s, km: haversineKm(ground, s) }))
    .sort((a, b) => a.km - b.km);
  const nearest = byDistance[0];
  const nearestReading = nearest ? latest.get(nearest.s.id) : undefined;
  const nearestInfo = nearest
    ? {
        name: nearest.s.name,
        distanceKm: round1(nearest.km),
        ageMinutes: nearestReading ? Math.round((now - nearestReading.measuredAt) / 60_000) : null,
      }
    : { name: "none", distanceKm: null, ageMinutes: null };

  // Pick the station with the best confidence score, not simply the closest one.
  let best: null | { s: Station; km: number; r: Reading; ageMin: number; c: ReturnType<typeof scoreConfidence> } = null;
  for (const { s, km } of byDistance) {
    if (km > MAX_STATION_RADIUS_KM) continue;
    const r = latest.get(s.id);
    if (!r) continue;
    const ageMin = Math.max(0, (now - r.measuredAt) / 60_000);
    const c = scoreConfidence(km, ageMin);
    if (!best || c.score > best.c.score) best = { s, km, r, ageMin, c };
  }

  if (!best) {
    // No usable station within range: fall back to the model alone, always Low confidence.
    if (!forecast) return null;
    const modelNow = forecastAt(forecast, now);
    if (modelNow === null) return null;
    return {
      ground,
      readingAqi: pm25ToAqi(modelNow),
      confidence: levelFromScore(MODEL_ONLY_SCORE),
      confidenceScore: MODEL_ONLY_SCORE,
      distancePenalty: 0,
      agePenalty: 0,
      method: "model-only",
      station: {
        stationId: "cams-model",
        name: "CAMS air-quality model",
        distanceKm: null,
        measuredAt: forecast.fetchedAt,
        ageMinutes: Math.round(Math.max(0, now - forecast.fetchedAt) / 60_000),
        pm25: modelNow,
        source: "model",
      },
      nearest: nearestInfo,
      usedNearest: false,
    };
  }

  return {
    ground,
    readingAqi: pm25ToAqi(best.r.pm25),
    confidence: best.c.level,
    confidenceScore: best.c.score,
    distancePenalty: best.c.distancePenalty,
    agePenalty: best.c.agePenalty,
    method: "station+diurnal",
    station: {
      stationId: best.s.id,
      name: best.s.name,
      distanceKm: round1(best.km),
      measuredAt: best.r.measuredAt,
      ageMinutes: Math.round(best.ageMin),
      pm25: best.r.pm25,
      source: best.r.source,
    },
    nearest: nearestInfo,
    usedNearest: nearest !== undefined && best.s.id === nearest.s.id,
  };
}

type Estimator = { method: EstimateMethod; est: (ms: number) => number | null };

// Decides how hourly PM2.5 is estimated for a ground:
//  1. model shape anchored to the station reading (best)
//  2. station reading scaled by a typical daily pattern (if no forecast)
//  3. the model alone (no station)
function planEstimator(a: GroundAssessment, forecast: Forecast | null | undefined): Estimator {
  if (a.method === "model-only" && forecast) {
    return { method: "model-only", est: (ms) => forecastAt(forecast, ms) };
  }
  if (forecast) {
    const modelAtReading = forecastAt(forecast, a.station.measuredAt);
    if (modelAtReading !== null) {
      const ratio = clamp(a.station.pm25 / Math.max(modelAtReading, MODEL_FLOOR), RATIO_MIN, RATIO_MAX);
      return {
        method: "station+forecast",
        est: (ms) => {
          const m = forecastAt(forecast, ms);
          return m === null ? null : m * ratio;
        },
      };
    }
  }
  const readingHour = istHour(a.station.measuredAt);
  return {
    method: "station+diurnal",
    est: (ms) => (a.station.pm25 * DIURNAL[istHour(ms)]) / DIURNAL[readingHour],
  };
}

function buildWindows(a: GroundAssessment, now: number, plan: Estimator): PracticeWindow[] {
  const first = Math.ceil((now + IST_OFFSET) / HOUR) * HOUR - IST_OFFSET; // next full IST hour
  const out: PracticeWindow[] = [];

  for (let i = 0; i < 24; i++) {
    const start = first + i * HOUR;
    const h = istHour(start);
    if (h < FIRST_START_HOUR || h > LAST_START_HOUR) continue;

    // average the AQI of each hour in the window, sampled at the middle of the hour
    const samples: number[] = [];
    for (let k = 0; k < WINDOW_HOURS; k++) {
      const pm = plan.est(start + k * HOUR + HOUR / 2);
      if (pm !== null) samples.push(pm25ToAqi(pm));
    }
    if (samples.length < WINDOW_HOURS) continue;
    const aqi = Math.round(samples.reduce((x, y) => x + y, 0) / samples.length);

    const fp = forecastPenalty(Math.max(0, (start - now) / HOUR), plan.method === "station+diurnal");
    const score = Math.max(0, a.confidenceScore - fp);

    out.push({
      rank: 0,
      groundId: a.ground.id,
      groundName: a.ground.name,
      start,
      end: start + WINDOW_HOURS * HOUR,
      aqi,
      category: aqiCategory(aqi).label,
      // Lower confidence => pessimistic adjustment, so shaky readings can't win by luck.
      riskAdjustedAqi: Math.round(aqi + (100 - score) * RISK_WEIGHT),
      confidence: levelFromScore(score),
      confidenceScore: score,
      distancePenalty: a.distancePenalty,
      agePenalty: a.agePenalty,
      forecastPenalty: fp,
      method: plan.method,
      station: a.station,
    });
  }
  return out;
}

function nowEstimate(plan: Estimator, now: number): number | null {
  const pm = plan.est(now);
  return pm === null ? null : pm25ToAqi(pm);
}

// AQI for each of the next 24 hours (IST hour boundaries), sampled mid-hour.
function hourlyOutlook(plan: Estimator, now: number): { t: number; aqi: number }[] {
  const start = Math.floor((now + IST_OFFSET) / HOUR) * HOUR - IST_OFFSET;
  const out: { t: number; aqi: number }[] = [];
  for (let i = 0; i < 24; i++) {
    const t = start + i * HOUR;
    const pm = plan.est(t + HOUR / 2);
    if (pm !== null) out.push({ t, aqi: pm25ToAqi(pm) });
  }
  return out;
}

export function rankGrounds(
  groundIds: string[],
  grounds: Ground[],
  stations: Station[],
  readings: Reading[],
  now: number,
  forecastFor?: ForecastLookup
): Omit<RankingResponse, "dataSource"> {
  const assessments: GroundAssessment[] = [];
  const plans = new Map<string, Estimator>();
  const unavailable: string[] = [];

  for (const id of groundIds) {
    const g = grounds.find((x) => x.id === id);
    if (!g) continue;
    const forecast = forecastFor?.(g.lat, g.lon) ?? null;
    const a = assessGround(g, stations, readings, now, forecast);
    if (!a) {
      unavailable.push(g.name);
      continue;
    }
    const plan = planEstimator(a, forecast);
    a.method = plan.method;
    plans.set(g.id, plan);
    assessments.push(a);
  }

  const all = assessments
    .flatMap((a) => buildWindows(a, now, plans.get(a.ground.id)!))
    .sort((x, y) => x.riskAdjustedAqi - y.riskAdjustedAqi || x.start - y.start);

  // Keep the best non-overlapping windows per ground
  const picked: PracticeWindow[] = [];
  for (const w of all) {
    if (picked.some((p) => p.groundId === w.groundId && w.start < p.end && p.start < w.end)) continue;
    picked.push(w);
  }
  picked.forEach((w, i) => (w.rank = i + 1));

  const summaries: GroundSummary[] = assessments
    .map((a) => {
      const plan = plans.get(a.ground.id)!;
      const nowAqi = nowEstimate(plan, now) ?? a.readingAqi;
      return {
        ...a,
        bestWindow: picked.find((w) => w.groundId === a.ground.id) ?? null,
        nowAqi,
        riskNow: Math.round(nowAqi + (100 - a.confidenceScore) * RISK_WEIGHT),
        hourly: hourlyOutlook(plan, now),
      };
    })
    .sort((a, b) => a.riskNow - b.riskNow);

  return { generatedAt: now, windows: picked, grounds: summaries, unavailable };
}
