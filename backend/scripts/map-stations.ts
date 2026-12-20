import { listStationMappings, setStationMapping } from "../src/db/repo";
import { findNearestPm25Location } from "../src/ingest/openaq";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const stations = await listStationMappings();
  const rows: Record<string, string | number>[] = [];

  for (const s of stations) {
    const m = await findNearestPm25Location(s); // sequential on purpose: gentle on the rate limit
    if (m) await setStationMapping(s.id, m.locationId, m.sensorId);
    rows.push({
      station: s.name,
      openaq: m ? `${m.name} (#${m.locationId})` : "NO MATCH",
      meters: m ? Math.round(m.distanceKm * 1000) : "-",
      sensor: m ? m.sensorId : "-",
    });
    await sleep(300);
  }
  console.table(rows);
  console.log("Unmatched stations keep their seeded values and are labelled 'simulated' in the UI.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
