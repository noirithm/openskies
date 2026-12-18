export type Ground = { id: string; name: string; area: string; lat: number; lon: number };
export type Station = { id: string; name: string; lat: number; lon: number };
export type Reading = { stationId: string; pm25: number; measuredAt: number };

export type Confidence = "High" | "Medium" | "Low";

export type StationUsed = {
  stationId: string;
  name: string;
  distanceKm: number;
  measuredAt: number;
  ageMinutes: number;
  pm25: number;
};

export type GroundAssessment = {
  ground: Ground;
  readingAqi: number;
  confidence: Confidence;
  confidenceScore: number;
  distancePenalty: number;
  agePenalty: number;
  station: StationUsed;
  nearest: { name: string; distanceKm: number; ageMinutes: number | null };
  usedNearest: boolean;
};

export type PracticeWindow = {
  rank: number;
  groundId: string;
  groundName: string;
  start: number;
  end: number;
  aqi: number;
  category: string;
  riskAdjustedAqi: number;
  confidence: Confidence;
  confidenceScore: number;
  distancePenalty: number;
  agePenalty: number;
  station: StationUsed;
};

export type GroundSummary = GroundAssessment & { bestWindow: PracticeWindow | null };

export type RankingResponse = {
  generatedAt: number;
  dataSource: "mock" | "live";
  lastRefreshAt?: number | null;
  windows: PracticeWindow[];
  grounds: GroundSummary[];
  unavailable: string[];
};
