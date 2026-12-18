import { listStations, putReadings, putRefreshStatus } from "../db/repo";
import { getSource } from "./source";

export async function refreshReadings(now: number = Date.now()) {
  const stations = await listStations();
  if (stations.length === 0) throw new Error("Catalog is empty. Run the seed script first.");

  const source = getSource();
  const readings = await source.fetchReadings(stations, now);
  const stationsUpdated = await putReadings(readings, source.name, now);

  await putRefreshStatus({
    lastRefreshAt: now,
    source: source.name,
    stationsRequested: stations.length,
    stationsUpdated,
  });
  return { source: source.name, stationsRequested: stations.length, stationsUpdated, refreshedAt: now };
}
