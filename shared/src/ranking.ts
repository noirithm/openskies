import { aqiCategory, pm25ToAqi } from "./aqi";
import { MAX_STATION_RADIUS_KM, scoreConfidence } from "./confidence";
import { haversineKm } from "./geo";
import type {
  Ground,
  GroundAssessment,
  GroundSummary,
  PracticeWindow,
  RankingResponse,
  Reading,
  Station,
} from "./types";

const HOUR = 3_600_000;
const IST_OFFSET = 19_800_000; // UTC+5:30
const WINDOW_HOURS = 2;
const FIRST_START_HOUR = 6; // practice starts 6:00 .. 17:00 IST
const LAST_START_HOUR = 17;
const RISK_WEIGHT = 0.8; // how hard low confidence pushes a window down the ranking

// Typical winter-smog diurnal shape for Delhi (relative PM2.5 by IST hour).
// Worst before sunrise and late night, best mid-afternoon.
const DIURNAL = [
  1.18, 1.2, 1.22, 1.24, 1.26, 1.26, 1.24, 1.2, 1.12, 1.0, 0.88, 0.8,
  0.74, 0.7, 0.68, 0.68, 0.74, 0.86, 1.0, 1.1, 1.15, 1.17, 1.18, 1.18,
];

const istHour = (ms: number) => new Date(ms + IST_OFFSET).getUTCHours();

function aqiAtHour(pm25: number, readingHour: number, hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  return pm25ToAqi((pm25 * DIURNAL[h]) / DIURNAL[readingHour]);
}

export function assessGround(
  ground: Ground,
  stations: Station[],
  readings: Reading[],
  now: number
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
  if (!nearest) return null;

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
  if (!best) return null;

  const nearestReading = latest.get(nearest.s.id);
  return {
    ground,
    readingAqi: pm25ToAqi(best.r.pm25),
    confidence: best.c.level,
    confidenceScore: best.c.score,
    distancePenalty: best.c.distancePenalty,
    agePenalty: best.c.agePenalty,
    station: {
      stationId: best.s.id,
      name: best.s.name,
      distanceKm: Math.round(best.km * 10) / 10,
      measuredAt: best.r.measuredAt,
      ageMinutes: Math.round(best.ageMin),
      pm25: best.r.pm25,
    },
    nearest: {
      name: nearest.s.name,
      distanceKm: Math.round(nearest.km * 10) / 10,
      ageMinutes: nearestReading ? Math.round((now - nearestReading.measuredAt) / 60_000) : null,
    },
    usedNearest: best.s.id === nearest.s.id,
  };
}

function buildWindows(a: GroundAssessment, now: number): PracticeWindow[] {
  const readingHour = istHour(a.station.measuredAt);
  const first = Math.ceil((now + IST_OFFSET) / HOUR) * HOUR - IST_OFFSET; // next full IST hour
  const out: PracticeWindow[] = [];

  for (let i = 0; i < 24; i++) {
    const start = first + i * HOUR;
    const h = istHour(start);
    if (h < FIRST_START_HOUR || h > LAST_START_HOUR) continue;

    let sum = 0;
    for (let k = 0; k < WINDOW_HOURS; k++) sum += aqiAtHour(a.station.pm25, readingHour, h + k);
    const aqi = Math.round(sum / WINDOW_HOURS);

    out.push({
      rank: 0,
      groundId: a.ground.id,
      groundName: a.ground.name,
      start,
      end: start + WINDOW_HOURS * HOUR,
      aqi,
      category: aqiCategory(aqi).label,
      // Lower confidence => pessimistic adjustment, so shaky readings can't win by luck.
      riskAdjustedAqi: Math.round(aqi + (100 - a.confidenceScore) * RISK_WEIGHT),
      confidence: a.confidence,
      confidenceScore: a.confidenceScore,
      distancePenalty: a.distancePenalty,
      agePenalty: a.agePenalty,
      station: a.station,
    });
  }
  return out;
}

export function rankGrounds(
  groundIds: string[],
  grounds: Ground[],
  stations: Station[],
  readings: Reading[],
  now: number
): Omit<RankingResponse, "dataSource"> {
  const assessments: GroundAssessment[] = [];
  const unavailable: string[] = [];

  for (const id of groundIds) {
    const g = grounds.find((x) => x.id === id);
    if (!g) continue;
    const a = assessGround(g, stations, readings, now);
    if (a) assessments.push(a);
    else unavailable.push(g.name);
  }

  const all = assessments
    .flatMap((a) => buildWindows(a, now))
    .sort((x, y) => x.riskAdjustedAqi - y.riskAdjustedAqi || x.start - y.start);

  // Keep the best non-overlapping windows per ground
  const picked: PracticeWindow[] = [];
  for (const w of all) {
    if (picked.some((p) => p.groundId === w.groundId && w.start < p.end && p.start < w.end)) continue;
    picked.push(w);
  }
  picked.forEach((w, i) => (w.rank = i + 1));

  const summaries: GroundSummary[] = assessments
    .map((a) => ({ ...a, bestWindow: picked.find((w) => w.groundId === a.ground.id) ?? null }))
    .sort((a, b) => (a.bestWindow?.rank ?? 99) - (b.bestWindow?.rank ?? 99));

  return { generatedAt: now, windows: picked, grounds: summaries, unavailable };
}
