import { refreshReadings } from "../src/ingest/refresh";

refreshReadings()
  .then((r) => console.log("Refreshed:", r))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
