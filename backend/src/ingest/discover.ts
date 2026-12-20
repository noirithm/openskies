import { haversineKm } from "@shared/geo";
import type { Reading } from "@shared/types";
import { getArea, listStationMappings, putArea, putReadings, touchArea, upsertStation } from "../db/repo";
import { fetchLatestPm25, findPm25LocationsNear } from "./openaq";

const CELL_DEG = 0.1; // ~11 km cells: one OpenAQ discovery per cell per week
const SEARCH_RADIUS_M = 25000;
const DISCOVERY_TTL_MS = 7 * 24 * 3600_000;
const RETRY_AFTER_FAILURE_MS = 5 * 60_000;
const TOUCH_EVERY_MS = 3600_000;
const MAX_NEW_STATIONS = 8;

export function cellOf(lat: number, lon: number) {
  const a = Math.floor(lat / CELL_DEG);
  const b = Math.floor(lon / CELL_DEG);
  return { id: `${a}_${b}`, lat: (a + 0.5) * CELL_DEG, lon: (b + 0.5) * CELL_DEG };
}

// Makes sure the cache has stations near this point. Cheap (one GetItem) when the area is known.
export async function ensureCoverage(lat: number, lon: number, now: number = Date.now()): Promise<void> {
  if (!process.env.OPENAQ_API_KEY) return; // mock deployments just use what is cached

  const cell = cellOf(lat, lon);
  const area = await getArea(cell.id);
  if (area && now - area.discoveredAt < DISCOVERY_TTL_MS) {
    if (now - area.lastRequestedAt > TOUCH_EVERY_MS) await touchArea(cell.id, now);
    return;
  }

  try {
    const [found, existing] = await Promise.all([
      findPm25LocationsNear(cell.lat, cell.lon, SEARCH_RADIUS_M, 100),
      listStationMappings(),
    ]);
    const known = new Set(existing.map((s) => s.openaqLocationId).filter(Boolean));

    const fresh = found
      .filter((f) => !known.has(f.locationId))
      .sort((x, y) => haversineKm(cell, x) - haversineKm(cell, y))
      .slice(0, MAX_NEW_STATIONS);

    const ids = fresh.map((f) => `oaq-${f.locationId}`);
    await Promise.all(
      fresh.map((f, i) =>
        upsertStation({
          id: ids[i],
          name: f.name,
          lat: f.lat,
          lon: f.lon,
          openaqLocationId: f.locationId,
          pm25SensorId: f.sensorId,
          dynamic: true,
          cell: cell.id,
        })
      )
    );

    const results = await Promise.allSettled(fresh.map((f) => fetchLatestPm25(f.locationId, f.sensorId)));
    const readings: Reading[] = [];
    results.forEach((r, i) => {
      if (r.status === "fulfilled" && r.value) readings.push({ stationId: ids[i], ...r.value });
    });
    if (readings.length > 0) await putReadings(readings, "openaq", now);

    await putArea(cell.id, { discoveredAt: now, lastRequestedAt: now, stationCount: fresh.length });
  } catch (err) {
    // Negative-cache: don't hammer OpenAQ while it is failing; retry in 5 minutes.
    await putArea(cell.id, {
      discoveredAt: now - DISCOVERY_TTL_MS + RETRY_AFTER_FAILURE_MS,
      lastRequestedAt: now,
      stationCount: area?.stationCount ?? 0,
    });
    throw err;
  }
}
