export type Ground = { id: string; name: string; area: string; lat: number; lon: number; sport?: string; distanceKm?: number };
export type Station = { id: string; name: string; lat: number; lon: number };
export type Reading = { stationId: string; pm25: number; measuredAt: number; source?: string };

export type Confidence = "High" | "Medium" | "Low";
export type EstimateMethod = "station+forecast" | "station+diurnal" | "model-only";

export type StationUsed = {
  stationId: string;
  name: string;
  distanceKm: number | null; // null for the model-only fallback (no station)
  measuredAt: number;
  ageMinutes: number;
  pm25: number;
  source?: string;
};

export type GroundAssessment = {
  ground: Ground;
  readingAqi: number;
  confidence: Confidence;
  confidenceScore: number;
  distancePenalty: number;
  agePenalty: number;
  method: EstimateMethod;
  station: StationUsed;
  nearest: { name: string; distanceKm: number | null; ageMinutes: number | null };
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
  forecastPenalty: number;
  method: EstimateMethod;
  station: StationUsed;
};

export type GroundSummary = GroundAssessment & {
  bestWindow: PracticeWindow | null;
  nowAqi: number;
  riskNow: number;
  hourly: { t: number; aqi: number }[];
};

export type RankingResponse = {
  generatedAt: number;
  dataSource: "mock" | "live";
  lastRefreshAt?: number | null;
  windows: PracticeWindow[];
  grounds: GroundSummary[];
  unavailable: string[];
};
