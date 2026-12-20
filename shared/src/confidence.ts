import type { Confidence } from "./types";

export const MAX_STATION_RADIUS_KM = 30;
export const MODEL_ONLY_SCORE = 30; // model-only estimates are always Low

export const levelFromScore = (score: number): Confidence =>
  score >= 70 ? "High" : score >= 40 ? "Medium" : "Low";

// 0-3 km: gentle. 3-5 km: steeper. >5 km: heavy, capped at 85 (beyond ~12 km can never be better than Low).
export function distancePenalty(km: number): number {
  if (km <= 3) return km * 3;
  if (km <= 5) return 9 + (km - 3) * 10;
  return Math.min(85, 29 + (km - 5) * 8);
}

// <=30 min: none. 30-120 min: up to 15. >2 h: heavy, capped at 60.
export function agePenalty(minutes: number): number {
  if (minutes <= 30) return 0;
  if (minutes <= 120) return ((minutes - 30) / 90) * 15;
  return Math.min(60, 15 + ((minutes - 120) / 60) * 15);
}

// Forecasts get less certain further out; the daily-pattern fallback is weaker than the model.
export function forecastPenalty(hoursAhead: number, usingFallbackPattern: boolean): number {
  const horizon = Math.min(15, Math.max(0, hoursAhead - 6) * 0.8);
  return Math.round(horizon + (usingFallbackPattern ? 8 : 0));
}

export function scoreConfidence(distanceKm: number, ageMinutes: number) {
  const dp = distancePenalty(distanceKm);
  const ap = agePenalty(ageMinutes);
  const score = Math.max(0, Math.round(100 - dp - ap));
  return { score, level: levelFromScore(score), distancePenalty: Math.round(dp), agePenalty: Math.round(ap) };
}
