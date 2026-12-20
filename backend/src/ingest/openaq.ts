import { haversineKm } from "@shared/geo";
import type { Reading, Station } from "@shared/types";
import type { StationMapping } from "../db/repo";
import type { ReadingSource } from "./source";

const BASE = "https://api.openaq.org/v3";
const PM25_PARAMETER_ID = 2;
const MATCH_RADIUS_M = 3000;
const BATCH_SIZE = 10;
const BATCH_DELAY_MS = 1500;
const MAX_STATION_SILENCE_MS = 14 * 24 * 3600_000; // ignore stations silent for 2 weeks

type OaqSensor = { id: number; parameter: { id: number; name: string } };
type OaqLocation = {
  id: number;
  name: string | null;
  coordinates: { latitude: number; longitude: number };
  sensors: OaqSensor[];
  datetimeLast?: { utc: string } | null;
};
type OaqLatest = { datetime: { utc: string }; value: number; sensorsId: number };
type OaqList<T> = { results: T[] };

async function get<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
  const apiKey = process.env.OPENAQ_API_KEY;
  if (!apiKey) throw new Error("OPENAQ_API_KEY is not set");

  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));

  const res = await fetch(url, {
    headers: { "X-API-Key": apiKey, Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 401) throw new Error("OpenAQ rejected the API key");
  if (res.status === 429) throw new Error("OpenAQ rate limit reached");
  if (!res.ok) throw new Error(`OpenAQ returned ${res.status} for ${path}`);
  return (await res.json()) as T;
}

const isPm25 = (s: OaqSensor) => s.parameter?.name === "pm25";

const isLongSilent = (loc: OaqLocation) => {
  const t = loc.datetimeLast?.utc ? Date.parse(loc.datetimeLast.utc) : NaN;
  return Number.isFinite(t) && Date.now() - t > MAX_STATION_SILENCE_MS;
};

// Used by `npm run db:map` to link our seeded stations to OpenAQ locations.
export async function findNearestPm25Location(station: Station) {
  const data = await get<OaqList<OaqLocation>>("/locations", {
    coordinates: `${station.lat},${station.lon}`,
    radius: MATCH_RADIUS_M,
    parameters_id: PM25_PARAMETER_ID,
    limit: 20,
  });

  let best: { locationId: number; sensorId: number; name: string; distanceKm: number } | null = null;
  for (const loc of data.results) {
    const sensor = loc.sensors?.find(isPm25);
    if (!sensor) continue;
    const km = haversineKm(station, { lat: loc.coordinates.latitude, lon: loc.coordinates.longitude });
    if (!best || km < best.distanceKm) {
      best = { locationId: loc.id, sensorId: sensor.id, name: loc.name ?? `Location ${loc.id}`, distanceKm: km };
    }
  }
  return best;
}

// Used by on-demand discovery for any place the user searches.
export async function findPm25LocationsNear(lat: number, lon: number, radiusM = 25000, limit = 100) {
  const data = await get<OaqList<OaqLocation>>("/locations", {
    coordinates: `${lat},${lon}`,
    radius: radiusM,
    parameters_id: PM25_PARAMETER_ID,
    limit,
  });
  return data.results.flatMap((loc) => {
    const sensor = loc.sensors?.find(isPm25);
    if (!sensor || isLongSilent(loc)) return [];
    return [
      {
        locationId: loc.id,
        sensorId: sensor.id,
        name: loc.name ?? `Station ${loc.id}`,
        lat: loc.coordinates.latitude,
        lon: loc.coordinates.longitude,
      },
    ];
  });
}

export async function fetchLatestPm25(
  locationId: number,
  sensorId: number
): Promise<Pick<Reading, "pm25" | "measuredAt"> | null> {
  const data = await get<OaqList<OaqLatest>>(`/locations/${locationId}/latest`, { limit: 100 });
  const hit = data.results.find((r) => r.sensorsId === sensorId);
  // Sensor error codes (negative values) and absurd spikes are dropped, not trusted.
  if (!hit || typeof hit.value !== "number" || hit.value < 0 || hit.value > 1500) return null;
  const measuredAt = Date.parse(hit.datetime.utc);
  return Number.isFinite(measuredAt) ? { pm25: hit.value, measuredAt } : null;
}

export const openAqSource: ReadingSource = {
  name: "openaq",
  async fetchReadings(stations: StationMapping[]) {
    const mapped = stations.filter((s) => s.openaqLocationId && s.pm25SensorId);
    if (mapped.length === 0) {
      throw new Error("No stations are mapped to OpenAQ yet. Run: npm run db:map");
    }

    const readings: Reading[] = [];
    let failed = stations.length - mapped.length; // unmapped stations keep their cached value

    for (let i = 0; i < mapped.length; i += BATCH_SIZE) {
      if (i > 0) await new Promise((r) => setTimeout(r, BATCH_DELAY_MS));
      const batch = mapped.slice(i, i + BATCH_SIZE); // small batches: gentle on OpenAQ limits
      const results = await Promise.allSettled(
        batch.map((s) => fetchLatestPm25(s.openaqLocationId!, s.pm25SensorId!))
      );
      results.forEach((r, j) => {
        if (r.status === "fulfilled" && r.value) {
          readings.push({ stationId: batch[j].id, ...r.value });
        } else {
          failed++;
          console.warn(`No usable reading for ${batch[j].name}`, r.status === "rejected" ? r.reason : "");
        }
      });
    }

    // Total failure: throw so nothing is overwritten and the failure shows up in the logs.
    if (readings.length === 0) throw new Error("OpenAQ returned no usable PM2.5 readings");
    return { readings, failed };
  },
};

// Stations inside a bounding box (used to build real coverage around an area).
export async function findPm25LocationsInBox(
  minLon: number,
  minLat: number,
  maxLon: number,
  maxLat: number,
  limit = 500
) {
  const data = await get<OaqList<OaqLocation>>("/locations", {
    bbox: [minLon, minLat, maxLon, maxLat].map((n) => n.toFixed(4)).join(","),
    parameters_id: PM25_PARAMETER_ID,
    limit,
  });
  return data.results.flatMap((loc) => {
    const sensor = loc.sensors?.find(isPm25);
    if (!sensor || isLongSilent(loc)) return [];
    return [
      {
        locationId: loc.id,
        sensorId: sensor.id,
        name: loc.name ?? `Station ${loc.id}`,
        lat: loc.coordinates.latitude,
        lon: loc.coordinates.longitude,
      },
    ];
  });
}
