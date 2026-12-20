import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { forecastCell, type Forecast } from "@shared/forecast";
import { rankGrounds, type ForecastLookup } from "@shared/ranking";
import type { Ground } from "@shared/types";
import { getRefreshStatus, listGrounds, listLatestReadings, listStations } from "../db/repo";
import { ensureForecast } from "../ingest/forecast";
import { json } from "./http";

const MAX_PLACES = 30;
const inIndia = (lat: number, lon: number) => lat >= 6 && lat <= 37.5 && lon >= 68 && lon <= 97.5;

function parsePlaces(body: string | undefined): Ground[] | string {
  let data: { places?: unknown };
  try {
    data = JSON.parse(body ?? "");
  } catch {
    return "Request body must be JSON";
  }
  const raw = data.places;
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_PLACES) {
    return `Provide 1 to ${MAX_PLACES} places`;
  }

  const seen = new Set<string>();
  const out: Ground[] = [];
  for (const p of raw) {
    const o = (p ?? {}) as Record<string, unknown>;
    const lat = Number(o.lat);
    const lon = Number(o.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return "Each place needs a numeric lat and lon";
    if (!inIndia(lat, lon)) return "Places must be within India";
    const id = String(o.id ?? "").replace(/[^\w.-]/g, "").slice(0, 40) || `p_${lat.toFixed(3)}_${lon.toFixed(3)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const dist = Number(o.distanceKm);
    out.push({
      id,
      name: String(o.name ?? "").trim().slice(0, 80) || "Custom location",
      area: String(o.area ?? "").trim().slice(0, 80),
      lat,
      lon,
      sport: typeof o.sport === "string" ? o.sport.slice(0, 30) : undefined,
      distanceKm: Number.isFinite(dist) ? dist : undefined,
    });
  }
  return out;
}

// Reads the DynamoDB cache. The only outside call is a one-off, cached model-forecast lookup
// for an area nobody has asked about recently.
export const handler = async (event: APIGatewayProxyEventV2) => {
  try {
    let places: Ground[];

    if (event.requestContext.http.method === "POST") {
      const parsed = parsePlaces(event.body);
      if (typeof parsed === "string") return json(400, { error: parsed });
      places = parsed;
    } else {
      const raw = event.queryStringParameters?.grounds ?? "";
      const ids = [...new Set(raw.split(",").map((s) => s.trim()).filter(Boolean))];
      if (ids.length < 1 || ids.length > MAX_PLACES) {
        return json(400, { error: `Provide 1 to ${MAX_PLACES} ground ids, e.g. ?grounds=kotla,jln` });
      }
      const catalog = await listGrounds();
      if (catalog.length === 0) return json(503, { error: "No data yet. Run the seed or refresh first." });
      const unknown = ids.filter((id) => !catalog.some((g) => g.id === id));
      if (unknown.length > 0) return json(400, { error: `Unknown ground id(s): ${unknown.join(", ")}` });
      places = ids.map((id) => catalog.find((g) => g.id === id)!);
    }

    // One forecast lookup per ~25 km cell, not per ground. Never breaks ranking.
    const cells = new Map<string, { lat: number; lon: number }>();
    for (const p of places) cells.set(forecastCell(p.lat, p.lon).id, { lat: p.lat, lon: p.lon });
    const forecasts = new Map<string, Forecast>();
    await Promise.all(
      [...cells.entries()].map(async ([id, c]) => {
        const f = await ensureForecast(c.lat, c.lon);
        if (f) forecasts.set(id, f);
      })
    );
    const forecastFor: ForecastLookup = (lat, lon) => forecasts.get(forecastCell(lat, lon).id) ?? null;

    const [stations, readings, status] = await Promise.all([
      listStations(),
      listLatestReadings(),
      getRefreshStatus(),
    ]);

    const result = rankGrounds(
      places.map((p) => p.id),
      places,
      stations,
      readings,
      Date.now(),
      forecastFor
    );
    const live = result.grounds.some((g) => g.station.source && g.station.source !== "mock");
    return json(200, {
      ...result,
      dataSource: live ? "live" : "mock",
      lastRefreshAt: status?.lastRefreshAt ?? null,
    });
  } catch (err) {
    console.error("rank failed", err);
    return json(500, { error: "Could not compute ranking" });
  }
};
