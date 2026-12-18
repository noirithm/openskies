import { getRefreshStatus } from "../db/repo";
import { refreshReadings } from "../ingest/refresh";
import { json } from "./http";

const COOLDOWN_MS = 5 * 60_000;

// Two triggers, one handler:
//  - POST /refresh (the "Refresh data" button): has a 5-minute cooldown so users can't hammer the source
//  - EventBridge schedule (commit 4): always runs, and throws on failure so the error is recorded
export const handler = async (event: unknown) => {
  const viaHttp = typeof event === "object" && event !== null && "requestContext" in event;
  try {
    if (viaHttp) {
      const status = await getRefreshStatus();
      if (status && Date.now() - status.lastRefreshAt < COOLDOWN_MS) {
        return json(200, {
          skipped: true,
          reason: "Data was refreshed less than 5 minutes ago",
          lastRefreshAt: status.lastRefreshAt,
        });
      }
    }
    const result = await refreshReadings();
    return viaHttp ? json(200, result) : result;
  } catch (err) {
    console.error("refresh failed", err);
    if (!viaHttp) throw err;
    return json(502, { error: "Refresh failed" });
  }
};
