import { GROUNDS } from "@shared/data/grounds";
import { getMockReadings } from "@shared/data/mockReadings";
import { STATIONS } from "@shared/data/stations";
import { rankGrounds } from "@shared/ranking";
import type { RankingResponse } from "@shared/types";

// Still mock-only in the browser. Commit 3 swaps this body for a fetch() to API Gateway.
export async function fetchRanking(groundIds: string[]): Promise<RankingResponse> {
  await new Promise((r) => setTimeout(r, 400)); // simulate network
  const now = Date.now();
  const result = rankGrounds(groundIds, GROUNDS, STATIONS, getMockReadings(now), now);
  return { ...result, dataSource: "mock" };
}
