import { haversineKm } from "@shared/geo";
import type { Reading } from "@shared/types";
import { getArea, listStationMappings, putArea, putReadings, touchArea, upsertStation } from "../db/repo";
import { fetchLatestPm25, findPm25LocationsInBox } from "./openaq";

export const CELL_DEG = 0.1; // ~11 km cells: one discovery per cell per week
const BBOX_MARGIN_DEG = 0.35; // look ~39 km around the cell so the real nearest stations are known
const DISCOVERY_TTL_MS = 7 * 24 * 3600_000;
const RETRY_AFTER_FAILURE_MS = 5 * 60_000;
const TOUCH_EVERY_MS = 3600_000;
const MAX_NEW_STATIONS = 25;
const LATEST_BATCH = 10;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function cellOf(lat: number, lon: number) {
  const a = Math.floor(lat / CELL_DEG);
  const b = Math.floor(lon / CELL_DEG);
  return { id: `${a}_${b}`, lat: (a + 0.5) * CELL_DEG, lon: (b + 0.5) * CELL_DEG };
}

export function cellCenter(id: string) {
  const [a, b] = id.split("_").map(Number);
  return { lat: (a + 0.5) * CELL_DEG, lon: (b + 0.5) * CELL_DEG };
}

// Makes sure the cache has real stations around this point. One GetItem when the area is known.
export async function ensureCoverage(lat: number, lon: number, now: number = Date.now()): Promise<void> {
  if (!process.env.OPENAQ_API_KEY) return; // mock deployments just use what is cached

  const cell = cellOf(lat, lon);
  const area = await getArea(cell.id);
  if (area && now - area.discoveredAt < DISCOVERY_TTL_MS) {
    if (now - area.lastRequestedAt > TOUCH_EVERY_MS) await touchArea(cell.id, now);
    return;
  }

  try {
    const m = BBOX_MARGIN_DEG;
    const [found, existing] = await Promise.all([
      findPm25LocationsInBox(cell.lon - m, cell.lat - m, cell.lon + m, cell.lat + m, 500),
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

    const readings: Reading[] = [];
    for (let i = 0; i < fresh.length; i += LATEST_BATCH) {
      if (i > 0) await sleep(1200); // gentle on OpenAQ's rate limits
      const batch = fresh.slice(i, i + LATEST_BATCH);
      const results = await Promise.allSettled(batch.map((f) => fetchLatestPm25(f.locationId, f.sensorId)));
      results.forEach((r, j) => {
        if (r.status === "fulfilled" && r.value) readings.push({ stationId: ids[i + j], ...r.value });
      });
    }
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
