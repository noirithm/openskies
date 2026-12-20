import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { haversineKm } from "@shared/geo";
import type { Ground } from "@shared/types";
import { getCachedSearch, putCachedSearch } from "../db/search-cache";
import { ensureCoverage } from "../ingest/discover";
import { findGrounds, SPORTS, type Sport } from "../ingest/overpass";
import { json } from "./http";

const CACHE_MAX_AGE_MS = 14 * 24 * 3600_000;
const MAX_RESULTS = 25;
const MARGIN_M = 1500; // the cache key snaps to ~1 km, so query a little wider and filter exactly below
const snap = (x: number) => Math.round(x * 100) / 100;
const inIndia = (lat: number, lon: number) => lat >= 6 && lat <= 37.5 && lon >= 68 && lon <= 97.5;

// GET /nearby?lat=..&lon=..&radius=5000&sport=cricket
export const handler = async (event: APIGatewayProxyEventV2) => {
  const q = event.queryStringParameters ?? {};
  const lat = Number(q.lat);
  const lon = Number(q.lon);
  const sport = (q.sport ?? "cricket") as Sport;
  const radiusM = Math.min(20_000, Math.max(500, Number(q.radius ?? 5000) || 5000));

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return json(400, { error: "lat and lon are required" });
  if (!inIndia(lat, lon)) return json(400, { error: "Locations must be within India" });
  if (!SPORTS.includes(sport)) return json(400, { error: `sport must be one of: ${SPORTS.join(", ")}` });

  const cLat = snap(lat);
  const cLon = snap(lon);
  const key = `nearby|${cLat}|${cLon}|${radiusM}|${sport}`;

  try {
    // Station discovery runs in parallel with the map lookup and never blocks it.
    const coverage = ensureCoverage(lat, lon).catch((err) => console.warn("coverage failed", err));

    let raw = await getCachedSearch<Ground[]>(key, CACHE_MAX_AGE_MS);
    const cached = raw !== null;
    if (!raw) {
      try {
        raw = await findGrounds(cLat, cLon, radiusM + MARGIN_M, sport);
        await putCachedSearch(key, raw);
      } catch (err) {
        console.warn("overpass failed, trying stale cache", err);
        raw = await getCachedSearch<Ground[]>(key, Number.MAX_SAFE_INTEGER);
        if (!raw) throw err;
      }
    }
    await coverage;

    const grounds = raw
      .map((g) => ({ ...g, distanceKm: Math.round(haversineKm({ lat, lon }, g) * 10) / 10 }))
      .filter((g) => g.distanceKm * 1000 <= radiusM)
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, MAX_RESULTS);

    return json(200, { grounds, cached, center: { lat, lon } }, "public, max-age=300");
  } catch (err) {
    console.error("nearby failed", err);
    return json(502, { error: "Couldn't load nearby grounds right now. Please try again in a moment." });
  }
};
