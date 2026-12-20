import { forecastCell, type Forecast } from "@shared/forecast";
import {
  getForecastItem,
  listForecastItems,
  listGrounds,
  putForecastItem,
  touchForecast,
  type ForecastItem,
} from "../db/repo";

// CAMS model PM2.5 via Open-Meteo (free for non-commercial use; attribution is shown in the UI).
const API = "https://air-quality-api.open-meteo.com/v1/air-quality";
const FRESH_MS = 6 * 3600_000; // serve cached forecasts up to 6 h old
const REFRESH_AFTER_MS = 3 * 3600_000; // the scheduled job re-fetches after 3 h
const ACTIVE_WINDOW_MS = 72 * 3600_000;
const TOUCH_EVERY_MS = 3600_000;
const MAX_CELLS_PER_RUN = 25;

type OpenMeteoResponse = { hourly?: { time: string[]; pm2_5: (number | null)[] } };

export async function fetchForecast(cell: string, lat: number, lon: number, now: number): Promise<Forecast> {
  const url = new URL(API);
  url.searchParams.set("latitude", lat.toFixed(3));
  url.searchParams.set("longitude", lon.toFixed(3));
  url.searchParams.set("hourly", "pm2_5");
  url.searchParams.set("past_days", "1"); // needed to compare the model with a reading from a few hours ago
  url.searchParams.set("forecast_days", "3");
  url.searchParams.set("timezone", "GMT");

  const res = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Open-Meteo returned ${res.status}`);

  const data = (await res.json()) as OpenMeteoResponse;
  const time = data.hourly?.time;
  const pm = data.hourly?.pm2_5;
  if (!time || !pm || time.length < 24 || time.length !== pm.length) throw new Error("Unexpected forecast response");

  const startMs = Date.parse(`${time[0]}Z`);
  if (!Number.isFinite(startMs) || Date.parse(`${time[1]}Z`) - startMs !== 3_600_000) {
    throw new Error("Forecast is not hourly");
  }
  return { cell, fetchedAt: now, startMs, pm25: pm };
}

// Cached lookup used by /rank. Never throws: returns stale data, or null, if the model is unreachable.
export async function ensureForecast(lat: number, lon: number, now: number = Date.now()): Promise<ForecastItem | null> {
  const cell = forecastCell(lat, lon);
  try {
    const cached = await getForecastItem(cell.id);
    if (cached && now - cached.fetchedAt < FRESH_MS) {
      if (now - cached.lastRequestedAt > TOUCH_EVERY_MS) await touchForecast(cell.id, now).catch(() => {});
      return cached;
    }
    try {
      const f = await fetchForecast(cell.id, cell.lat, cell.lon, now);
      const item: ForecastItem = { ...f, lat: cell.lat, lon: cell.lon, lastRequestedAt: now };
      await putForecastItem(item);
      return item;
    } catch (err) {
      console.warn("forecast fetch failed", cell.id, err);
      return cached; // stale beats nothing
    }
  } catch (err) {
    console.warn("forecast lookup failed", cell.id, err);
    return null;
  }
}

// Scheduled: keeps forecasts warm for the seeded grounds and any cell used in the last 72 h.
export async function refreshForecasts(now: number = Date.now()): Promise<number> {
  const [grounds, items] = await Promise.all([listGrounds(), listForecastItems()]);
  const existing = new Map(items.map((i) => [i.cell, i]));

  const cells = new Map<string, { lat: number; lon: number }>();
  for (const g of grounds) {
    const c = forecastCell(g.lat, g.lon);
    cells.set(c.id, { lat: c.lat, lon: c.lon });
  }
  for (const i of items) {
    if (now - i.lastRequestedAt < ACTIVE_WINDOW_MS) cells.set(i.cell, { lat: i.lat, lon: i.lon });
  }

  const due = [...cells.entries()]
    .filter(([id]) => {
      const e = existing.get(id);
      return !e || now - e.fetchedAt >= REFRESH_AFTER_MS;
    })
    .sort(([a], [b]) => (existing.get(a)?.fetchedAt ?? 0) - (existing.get(b)?.fetchedAt ?? 0))
    .slice(0, MAX_CELLS_PER_RUN);

  let updated = 0;
  for (const [id, c] of due) {
    try {
      const f = await fetchForecast(id, c.lat, c.lon, now);
      await putForecastItem({ ...f, lat: c.lat, lon: c.lon, lastRequestedAt: existing.get(id)?.lastRequestedAt ?? now });
      updated++;
    } catch (err) {
      console.warn("forecast refresh failed", id, err);
    }
  }
  return updated;
}
