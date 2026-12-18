export const TABLE_NAME = process.env.TABLE_NAME ?? "ClearAirWindow";

// Single-table key design (see README): every access pattern is one partition read.
export const key = {
  ground: (id: string) => ({ PK: "CATALOG", SK: `GROUND#${id}` }),
  station: (id: string) => ({ PK: "CATALOG", SK: `STATION#${id}` }),
  latest: (stationId: string) => ({ PK: "LATEST", SK: `STATION#${stationId}` }),
  refresh: { PK: "META", SK: "REFRESH" },
};
