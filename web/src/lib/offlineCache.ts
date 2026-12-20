import type { PracticeWindow, RankingResponse } from "@shared/types";

// Last good ranking per search, kept on this device so the app still shows
// something useful with no signal. Everything shown from here is labelled
// as saved, and every station age is moved forward to "now".
const KEY = "openskies:cache:v1";
const MAX_ENTRIES = 6;
type Entry = { key: string; data: RankingResponse };

export const cacheKey = (c: { lat: number; lon: number }, sport: string, radiusKm: number) =>
  `${c.lat.toFixed(2)},${c.lon.toFixed(2)}|${sport}|${radiusKm}`;

function readAll(): Entry[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveCache(key: string, data: RankingResponse) {
  const rest = readAll().filter((e) => e.key !== key);
  for (let n = MAX_ENTRIES; n >= 1; n--) {
    try {
      localStorage.setItem(KEY, JSON.stringify([{ key, data }, ...rest].slice(0, n)));
      return;
    } catch {
      /* quota: retry with fewer entries */
    }
  }
}

export function loadCache(key: string): { savedAt: number; data: RankingResponse } | null {
  const hit = readAll().find((e) => e.key === key);
  return hit ? { savedAt: hit.data.generatedAt, data: hit.data } : null;
}

// Move readings forward in time so ages are honest, and drop hours/windows already past.
export function ageData(d: RankingResponse, nowMs = Date.now()): RankingResponse {
  const delta = Math.max(0, (nowMs - d.generatedAt) / 60_000);
  const st = <T extends { ageMinutes: number }>(s: T): T => ({ ...s, ageMinutes: s.ageMinutes + delta });
  const win = (w: PracticeWindow): PracticeWindow => ({ ...w, station: st(w.station) });
  return {
    ...d,
    generatedAt: nowMs,
    windows: d.windows.filter((w) => w.end >= nowMs).map(win),
    grounds: d.grounds.map((g) => ({
      ...g,
      station: st(g.station),
      nearest: { ...g.nearest, ageMinutes: g.nearest.ageMinutes === null ? null : g.nearest.ageMinutes + delta },
      bestWindow: g.bestWindow && g.bestWindow.end >= nowMs ? win(g.bestWindow) : null,
      hourly: g.hourly.filter((h) => h.t >= nowMs - 3_600_000),
    })),
  };
}
