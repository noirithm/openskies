import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { rankGrounds } from "@shared/ranking";
import { getRefreshStatus, listGrounds, listLatestReadings, listStations } from "../db/repo";
import { json } from "./http";

const MAX_GROUNDS = 4;

// GET /rank?grounds=kotla,jln
// Reads only the DynamoDB cache. It never calls an external API.
export const handler = async (event: APIGatewayProxyEventV2) => {
  try {
    const raw = event.queryStringParameters?.grounds ?? "";
    const ids = [...new Set(raw.split(",").map((s) => s.trim()).filter(Boolean))];
    if (ids.length < 1 || ids.length > MAX_GROUNDS) {
      return json(400, { error: `Provide 1 to ${MAX_GROUNDS} ground ids, e.g. ?grounds=kotla,jln` });
    }

    const [grounds, stations, readings, status] = await Promise.all([
      listGrounds(),
      listStations(),
      listLatestReadings(),
      getRefreshStatus(),
    ]);
    if (grounds.length === 0) {
      return json(503, { error: "No data yet. Run the seed or refresh first." });
    }

    const unknown = ids.filter((id) => !grounds.some((g) => g.id === id));
    if (unknown.length > 0) return json(400, { error: `Unknown ground id(s): ${unknown.join(", ")}` });

    const result = rankGrounds(ids, grounds, stations, readings, Date.now());
    return json(200, {
      ...result,
      dataSource: status?.source === "mock" ? "mock" : "live",
      lastRefreshAt: status?.lastRefreshAt ?? null,
    });
  } catch (err) {
    console.error("rank failed", err);
    return json(500, { error: "Could not compute ranking" });
  }
};
