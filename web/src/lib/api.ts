import { getMockReadings } from "@shared/data/mockReadings";
import { STATIONS } from "@shared/data/stations";
import { rankGrounds } from "@shared/ranking";
import type { Ground, RankingResponse } from "@shared/types";

const API = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");

export type RefreshResult = { skipped?: boolean; reason?: string; stationsUpdated?: number };

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, init);
  } catch {
    throw new Error("Can't reach the server. Check your connection and try again.");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `Request failed (${res.status})`);
  return body as T;
}

export async function fetchRanking(places: Ground[]): Promise<RankingResponse> {
  if (!API) {
    // Local mock mode (no NEXT_PUBLIC_API_URL): only the seeded Delhi stations exist
    await new Promise((r) => setTimeout(r, 400));
    const now = Date.now();
    const result = rankGrounds(
      places.map((p) => p.id),
      places,
      STATIONS,
      getMockReadings(now),
      now
    );
    return { ...result, dataSource: "mock", lastRefreshAt: now };
  }
  return http<RankingResponse>("/rank", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ places }),
  });
}

export async function searchPlaces(query: string): Promise<Ground[]> {
  if (!API) throw new Error("Place search needs the live API (set NEXT_PUBLIC_API_URL).");
  const r = await http<{ places: Ground[] }>(`/search?q=${encodeURIComponent(query.trim())}`);
  return r.places;
}

export async function refreshData(): Promise<RefreshResult> {
  if (!API) {
    await new Promise((r) => setTimeout(r, 400));
    return { skipped: true, reason: "Demo mode: no API configured, readings are simulated." };
  }
  return http<RefreshResult>("/refresh", { method: "POST" });
}
