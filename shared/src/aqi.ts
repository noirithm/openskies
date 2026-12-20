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

export type Verdict = { label: "Go" | "Caution" | "No-go"; cls: string; advice: string };

// Simple, actionable guidance for training. General information, not medical advice.
export function verdictFor(aqi: number): Verdict {
  if (aqi <= 100) return { label: "Go", cls: "bg-emerald-600 text-white", advice: "Good to train." };
  if (aqi <= 200)
    return { label: "Go", cls: "bg-emerald-600 text-white", advice: "Fine for most players. Anyone with asthma should take it easy." };
  if (aqi <= 300)
    return { label: "Caution", cls: "bg-amber-500 text-white", advice: "Keep it short and light. Skip hard conditioning." };
  return { label: "No-go", cls: "bg-red-600 text-white", advice: "Avoid outdoor training. Move indoors if you can." };
}
