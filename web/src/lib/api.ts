import { GROUNDS } from "@shared/data/grounds";
import { getMockReadings } from "@shared/data/mockReadings";
import { STATIONS } from "@shared/data/stations";
import { rankGrounds } from "@shared/ranking";
import type { RankingResponse } from "@shared/types";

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

export async function fetchRanking(groundIds: string[]): Promise<RankingResponse> {
  if (!API) {
    // Local mock mode (no NEXT_PUBLIC_API_URL)
    await new Promise((r) => setTimeout(r, 400));
    const now = Date.now();
    const result = rankGrounds(groundIds, GROUNDS, STATIONS, getMockReadings(now), now);
    return { ...result, dataSource: "mock", lastRefreshAt: now };
  }
  return http<RankingResponse>(`/rank?grounds=${encodeURIComponent(groundIds.join(","))}`);
}

export async function refreshData(): Promise<RefreshResult> {
  if (!API) {
    await new Promise((r) => setTimeout(r, 400));
    return { skipped: true, reason: "Demo mode: no API configured, readings are simulated." };
  }
  return http<RefreshResult>("/refresh", { method: "POST" });
}
