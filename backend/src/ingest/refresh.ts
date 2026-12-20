import { haversineKm } from "@shared/geo";
import { listActiveCells, listStationMappings, putReadings, putRefreshStatus, type StationMapping } from "../db/repo";
import { cellCenter } from "./discover";
import { refreshForecasts } from "./forecast";
import { getSource } from "./source";

const ACTIVE_WINDOW_MS = 72 * 3600_000;
const ACTIVE_RADIUS_KM = 45;
const MAX_STATIONS_PER_RUN = 80;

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

  const centers = [...(await listActiveCells(now - ACTIVE_WINDOW_MS))].map(cellCenter);
  const isActive = (s: StationMapping) => !s.dynamic || centers.some((c) => haversineKm(c, s) <= ACTIVE_RADIUS_KM);
  const stations = all
    .filter(isActive)
    .sort((a, b) => Number(!!a.dynamic) - Number(!!b.dynamic)) // seeded stations first
    .slice(0, MAX_STATIONS_PER_RUN);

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
