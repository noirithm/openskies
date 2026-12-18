import { GROUNDS } from "./data/grounds";
import { getMockReadings } from "./data/mockReadings";
import { STATIONS } from "./data/stations";
import { rankGrounds } from "./ranking";
import type { RankingResponse } from "./types";

// Commit 1: runs fully in the browser on mock data.
// Commit 3 swaps this body for a fetch() to API Gateway; the UI won't change.
export async function fetchRanking(groundIds: string[]): Promise<RankingResponse> {
  await new Promise((r) => setTimeout(r, 400)); // simulate network
  const now = Date.now();
  const result = rankGrounds(groundIds, GROUNDS, STATIONS, getMockReadings(now), now);
  return { ...result, dataSource: "mock" };
}
