import { GROUNDS } from "@shared/data/grounds";
import { STATIONS } from "@shared/data/stations";
import { putCatalog } from "../src/db/repo";
import { refreshReadings } from "../src/ingest/refresh";

async function main() {
  await putCatalog(GROUNDS, STATIONS);
  console.log(`Seeded ${GROUNDS.length} grounds and ${STATIONS.length} stations`);

  // With DATA_SOURCE=mock this caches the scripted demo readings, so the app works offline.
  const result = await refreshReadings();
  console.log("Cached readings:", result);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
