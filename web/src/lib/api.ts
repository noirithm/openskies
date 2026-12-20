import type { Ground, RankingResponse } from "@shared/types";

const API = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");

export type Sport = "cricket" | "football" | "running" | "any";
export type RefreshResult = { skipped?: boolean; reason?: string; stationsUpdated?: number };

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API) throw new Error("The app needs its API: set NEXT_PUBLIC_API_URL in web/.env.local");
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

export async function fetchNearby(center: { lat: number; lon: number }, radiusKm: number, sport: Sport) {
  const qs = `lat=${center.lat.toFixed(5)}&lon=${center.lon.toFixed(5)}&radius=${radiusKm * 1000}&sport=${sport}`;
  const r = await http<{ grounds: Ground[] }>(`/nearby?${qs}`);
  return r.grounds;
}

export async function fetchRanking(places: Ground[]): Promise<RankingResponse> {
  return http<RankingResponse>("/rank", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ places }),
  });
}

export async function searchPlaces(query: string): Promise<Ground[]> {
  const r = await http<{ places: Ground[] }>(`/search?q=${encodeURIComponent(query.trim())}`);
  return r.places;
}

export async function refreshData(): Promise<RefreshResult> {
  return http<RefreshResult>("/refresh", { method: "POST" });
}
