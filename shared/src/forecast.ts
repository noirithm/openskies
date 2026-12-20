export type Forecast = {
  cell: string;
  fetchedAt: number; // when we cached it
  startMs: number; // timestamp of pm25[0], hourly steps
  pm25: (number | null)[]; // ug/m3
};

export const FORECAST_CELL_DEG = 0.25; // the model grid is coarse, so share one forecast per ~25 km cell

export function forecastCell(lat: number, lon: number) {
  const a = Math.floor(lat / FORECAST_CELL_DEG);
  const b = Math.floor(lon / FORECAST_CELL_DEG);
  return { id: `${a}_${b}`, lat: (a + 0.5) * FORECAST_CELL_DEG, lon: (b + 0.5) * FORECAST_CELL_DEG };
}

// Linear interpolation between hourly points. Null if outside the range or data is missing.
export function forecastAt(f: Forecast, ms: number): number | null {
  const idx = (ms - f.startMs) / 3_600_000;
  if (idx < 0 || idx > f.pm25.length - 1) return null;
  const i0 = Math.floor(idx);
  const i1 = Math.min(i0 + 1, f.pm25.length - 1);
  const a = f.pm25[i0];
  const b = f.pm25[i1];
  if (a === null || a === undefined || b === null || b === undefined) return null;
  return a + (b - a) * (idx - i0);
}
