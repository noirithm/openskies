import type { Confidence } from "./types";

export const MAX_STATION_RADIUS_KM = 30;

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

export function scoreConfidence(distanceKm: number, ageMinutes: number) {
  const dp = distancePenalty(distanceKm);
  const ap = agePenalty(ageMinutes);
  const score = Math.max(0, Math.round(100 - dp - ap));
  const level: Confidence = score >= 70 ? "High" : score >= 40 ? "Medium" : "Low";
  return { score, level, distancePenalty: Math.round(dp), agePenalty: Math.round(ap) };
}
