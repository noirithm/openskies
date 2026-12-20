import { haversineKm } from "@shared/geo";
import type { Ground } from "@shared/types";

export type Sport = "cricket" | "football" | "running" | "any";
export const SPORTS: Sport[] = ["cricket", "football", "running", "any"];

// Free public servers: results are cached by the caller for 14 days, and servers are asked in parallel.
const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];
const TIMEOUT_MS = 20_000;
const USER_AGENT = "ClearAirWindow/1.0 (hackathon demo; air-quality planner for outdoor sport)";
const LEISURE_TYPES = ["pitch", "stadium", "sports_centre", "track"];
const DEDUPE_M = 120;

type OverpassElement = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

// Exact leisure= matches come first because Overpass can index them (much faster than a regex scan).
function clauses(sport: Sport): string[] {
  if (sport === "any") return LEISURE_TYPES.map((t) => `["leisure"="${t}"]`);
  const re = sport === "cricket" ? "cricket" : sport === "football" ? "soccer|football" : "running|athletics";
  const base = LEISURE_TYPES.map((t) => `["leisure"="${t}"]["sport"~"${re}"]`);
  return sport === "running" ? [...base, `["leisure"="track"]`] : base;
}

function buildQuery(lat: number, lon: number, radiusM: number, sport: Sport): string {
  const around = `(around:${Math.round(radiusM)},${lat},${lon})`;
  const body = clauses(sport).map((c) => `nwr${c}${around};`).join("\n");
  return `[out:json][timeout:15];\n(\n${body}\n);\nout center tags 120;`;
}

async function queryOne(url: string, query: string): Promise<{ elements: OverpassElement[] }> {
  const host = new URL(url).hostname;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": USER_AGENT },
      body: new URLSearchParams({ data: query }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const text = await res.text();
    let data: { elements?: OverpassElement[]; remark?: string } | null = null;
    try {
      data = JSON.parse(text);
    } catch {
      /* busy or broken servers answer with an XML or HTML page */
    }
    if (!res.ok || !data) {
      const hint = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
      throw new Error(`HTTP ${res.status} ${hint}`);
    }
    if (data.remark && /runtime error|timed out|out of memory|rate_limited/i.test(data.remark)) {
      throw new Error(data.remark.slice(0, 120));
    }
    return { elements: data.elements ?? [] };
  } catch (err) {
    throw new Error(`${host}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

// Ask every server at once, use the first good answer.
async function runQuery(query: string): Promise<{ elements: OverpassElement[] }> {
  try {
    return await Promise.any(ENDPOINTS.map((u) => queryOne(u, query)));
  } catch (err) {
    const msgs = err instanceof AggregateError ? err.errors.map((e) => (e instanceof Error ? e.message : String(e))) : [String(err)];
    throw new Error(`Overpass unavailable: ${msgs.join(" | ")}`);
  }
}

function toGround(e: OverpassElement): { ground: Ground; named: boolean } | null {
  const p = e.type === "node" ? (e.lat !== undefined && e.lon !== undefined ? { lat: e.lat, lon: e.lon } : null) : e.center;
  if (!p) return null;
  const tags = e.tags ?? {};
  const sport = (tags.sport ?? "").split(";")[0].replace(/_/g, " ").trim();
  const kind = tags.leisure === "stadium" ? "stadium" : tags.leisure === "track" ? "track" : "ground";
  const name = (tags.name || tags["name:en"] || "").trim();
  const area = [tags["addr:suburb"], tags["addr:city"]].filter(Boolean).join(", ");
  return {
    named: name.length > 0,
    ground: {
      id: `osm_${e.type[0]}${e.id}`,
      name: name || `Unnamed ${sport ? `${sport} ` : "sports "}${kind}`,
      area,
      lat: p.lat,
      lon: p.lon,
      sport: sport || undefined,
    },
  };
}

export async function findGrounds(lat: number, lon: number, radiusM: number, sport: Sport): Promise<Ground[]> {
  const { elements } = await runQuery(buildQuery(lat, lon, radiusM, sport));
  const items = elements.map(toGround).filter((x): x is { ground: Ground; named: boolean } => x !== null);

  // Named grounds first, then nearest. Drop duplicates (several pitches inside one stadium).
  items.sort(
    (a, b) =>
      Number(b.named) - Number(a.named) || haversineKm({ lat, lon }, a.ground) - haversineKm({ lat, lon }, b.ground)
  );
  const kept: Ground[] = [];
  for (const { ground } of items) {
    if (kept.some((k) => haversineKm(k, ground) * 1000 < DEDUPE_M)) continue;
    kept.push(ground);
  }
  return kept;
}
