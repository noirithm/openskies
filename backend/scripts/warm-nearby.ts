import { putCachedSearch } from "../src/db/search-cache";
import { findGrounds, SPORTS, type Sport } from "../src/ingest/overpass";

// usage: npm run warm -- <lat> <lon> [radiusKm=5] [sport=cricket]
const [latS, lonS, radiusS = "5", sportS = "cricket"] = process.argv.slice(2);
const lat = Number(latS);
const lon = Number(lonS);
const radiusM = Number(radiusS) * 1000;
const sport = sportS as Sport;
if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(radiusM) || !SPORTS.includes(sport)) {
  console.error(`usage: npm run warm -- <lat> <lon> [radiusKm] [${SPORTS.join("|")}]`);
  process.exit(1);
}

const snap = (x: number) => Math.round(x * 100) / 100;
const key = `nearby|${snap(lat)}|${snap(lon)}|${radiusM}|${sport}`; // must match handlers/nearby.ts

findGrounds(snap(lat), snap(lon), radiusM + 1500, sport)
  .then(async (grounds) => {
    await putCachedSearch(key, grounds);
    console.log(`Cached ${grounds.length} grounds under ${key}`);
    grounds.slice(0, 10).forEach((g) => console.log(" -", g.name, g.lat.toFixed(4), g.lon.toFixed(4)));
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
