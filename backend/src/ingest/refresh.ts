import { listActiveCells, listStationMappings, putReadings, putRefreshStatus } from "../db/repo";
import { refreshForecasts } from "./forecast";
import { getSource } from "./source";

const ACTIVE_WINDOW_MS = 72 * 3600_000;

export async function refreshReadings(now: number = Date.now()) {
  const all = await listStationMappings();
  if (all.length === 0) throw new Error("Catalog is empty. Run the seed script first.");

  // Forecasts don't depend on OpenAQ, so refresh them first: an OpenAQ outage must not starve them.
  let forecastsUpdated = 0;
  try {
    forecastsUpdated = await refreshForecasts(now);
  } catch (err) {
    console.warn("forecast refresh failed", err);
  }

  const activeCells = await listActiveCells(now - ACTIVE_WINDOW_MS);
  const stations = all.filter((s) => !s.dynamic || (s.cell !== undefined && activeCells.has(s.cell)));

  const source = getSource();
  const { readings, failed } = await source.fetchReadings(stations, now);
  const stationsUpdated = await putReadings(readings, source.name, now);

  await putRefreshStatus({
    lastRefreshAt: now,
    source: source.name,
    stationsRequested: stations.length,
    stationsUpdated,
    stationsFailed: failed,
    forecastsUpdated,
  });
  return {
    source: source.name,
    stationsRequested: stations.length,
    stationsUpdated,
    stationsFailed: failed,
    forecastsUpdated,
    refreshedAt: now,
  };
}
