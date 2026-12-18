// India NAQI categories (class names are literal so Tailwind keeps them)
export const AQI_CATEGORIES = [
  { max: 50, label: "Good", cls: "bg-emerald-100 text-emerald-800" },
  { max: 100, label: "Satisfactory", cls: "bg-lime-100 text-lime-800" },
  { max: 200, label: "Moderate", cls: "bg-yellow-100 text-yellow-800" },
  { max: 300, label: "Poor", cls: "bg-orange-100 text-orange-800" },
  { max: 400, label: "Very Poor", cls: "bg-red-100 text-red-800" },
  { max: Infinity, label: "Severe", cls: "bg-purple-200 text-purple-900" },
];

export function aqiCategory(aqi: number) {
  return AQI_CATEGORIES.find((c) => aqi <= c.max)!;
}

// PM2.5 (ug/m3) -> India NAQI sub-index, linear interpolation between breakpoints
const BREAKPOINTS: [number, number, number, number][] = [
  [0, 30, 0, 50],
  [30, 60, 50, 100],
  [60, 90, 100, 200],
  [90, 120, 200, 300],
  [120, 250, 300, 400],
  [250, 500, 400, 500],
];

export function pm25ToAqi(pm25: number): number {
  const c = Math.max(0, pm25);
  for (const [cLow, cHigh, iLow, iHigh] of BREAKPOINTS) {
    if (c <= cHigh) return Math.round(iLow + ((c - cLow) / (cHigh - cLow)) * (iHigh - iLow));
  }
  return 500;
}
