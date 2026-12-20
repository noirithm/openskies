import { getMockReadings } from "@shared/data/mockReadings";
import type { Reading } from "@shared/types";
import type { StationMapping } from "../db/repo";
import { openAqSource } from "./openaq";

export type FetchResult = { readings: Reading[]; failed: number };

export type ReadingSource = {
  name: string;
  fetchReadings(stations: StationMapping[], now: number): Promise<FetchResult>;
};

const mockSource: ReadingSource = {
  name: "mock",
  fetchReadings: async (_stations, now) => ({ readings: getMockReadings(now), failed: 0 }),
};

export function getSource(): ReadingSource {
  const name = process.env.DATA_SOURCE ?? "mock";
  if (name === "mock") return mockSource;
  if (name === "openaq") return openAqSource;
  throw new Error(`Unknown DATA_SOURCE "${name}"`);
}
