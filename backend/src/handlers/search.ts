import type { APIGatewayProxyEventV2 } from "aws-lambda";
import type { Ground } from "@shared/types";
import { acquireGate, getCachedSearch, putCachedSearch } from "../db/search-cache";
import { json } from "./http";

const USER_AGENT = "ClearAirWindow/1.0 (hackathon demo; air-quality planner for cricket practice)";
const CACHE_MAX_AGE_MS = 30 * 24 * 3600_000;

type NominatimHit = { lat: string; lon: string; name?: string; display_name: string };

function toPlace(h: NominatimHit): Ground | null {
  const lat = Number(h.lat);
  const lon = Number(h.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const parts = h.display_name.split(",").map((s) => s.trim());
  return {
    id: `p_${lat.toFixed(3)}_${lon.toFixed(3)}`,
    name: h.name || parts[0],
    area: parts.slice(1, 4).join(", "),
    lat,
    lon,
  };
}

// GET /search?q=wankhede stadium   (India only, submit-based, results cached)
export const handler = async (event: APIGatewayProxyEventV2) => {
  const q = (event.queryStringParameters?.q ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (q.length < 3 || q.length > 80) return json(400, { error: "Type at least 3 characters" });

  try {
    const cached = await getCachedSearch<Ground[]>(q, CACHE_MAX_AGE_MS);
    if (cached) return json(200, { places: cached, cached: true }, "public, max-age=3600");

    if (!(await acquireGate(Date.now()))) {
      return json(429, { error: "Search is busy right now. Try again in a moment." });
    }

    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", q);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("countrycodes", "in");
    url.searchParams.set("limit", "6");
    url.searchParams.set("accept-language", "en");

    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`Nominatim returned ${res.status}`);

    const hits = (await res.json()) as NominatimHit[];
    const places = [...new Map(hits.map(toPlace).filter((p): p is Ground => p !== null).map((p) => [p.id, p])).values()];

    await putCachedSearch(q, places);
    return json(200, { places, cached: false });
  } catch (err) {
    console.error("search failed", err);
    return json(502, { error: "Place search is unavailable right now" });
  }
};
