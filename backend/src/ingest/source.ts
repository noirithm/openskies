import { getMockReadings } from "@shared/data/mockReadings";
import type { Reading, Station } from "@shared/types";

export type ReadingSource = {
  name: string;
  fetchReadings(stations: Station[], now: number): Promise<Reading[]>;
};

const mockSource: ReadingSource = {
  name: "mock",
  fetchReadings: async (_stations, now) => getMockReadings(now),
};

// Commit 4 adds an "openaq" source here.
export function getSource(): ReadingSource {
  const name = process.env.DATA_SOURCE ?? "mock";
  if (name === "mock") return mockSource;
  throw new Error(`Unknown DATA_SOURCE "${name}"`);
}
