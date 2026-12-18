import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import type { RankingResponse } from "@shared/types";
import { handler as grounds } from "../src/handlers/grounds";
import { handler as rank } from "../src/handlers/rank";
import { handler as refresh } from "../src/handlers/refresh";

const event = (qs: Record<string, string> = {}) =>
  ({ queryStringParameters: qs, requestContext: {} }) as unknown as APIGatewayProxyEventV2;

const body = (res: APIGatewayProxyStructuredResultV2) => JSON.parse(res.body ?? "{}");
const ist = (ms: number) =>
  new Date(ms).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true });

async function main() {
  const g = await grounds(event());
  console.log(`GET /grounds -> ${g.statusCode}, ${body(g).grounds?.length} grounds`);

  const r = await rank(event({ grounds: "kotla,du-north,iitd,gnoida" }));
  const data = body(r) as RankingResponse;
  console.log(`GET /rank -> ${r.statusCode} (source: ${data.dataSource})`);
  console.table(
    data.grounds.map((x) => ({
      ground: x.ground.name,
      confidence: `${x.confidence} (${x.confidenceScore})`,
      station: x.station.name,
      km: x.station.distanceKm,
      ageMin: x.station.ageMinutes,
      bestWindow: x.bestWindow ? `${ist(x.bestWindow.start)}-${ist(x.bestWindow.end)}` : "-",
      estAqi: x.bestWindow?.aqi,
    }))
  );
  console.log("Top 3 windows:");
  data.windows.slice(0, 3).forEach((w) =>
    console.log(`  #${w.rank} ${w.groundName} ${ist(w.start)} AQI ${w.aqi} [${w.confidence}] via ${w.station.name}`)
  );

  console.log("No ids  ->", (await rank(event())).statusCode, "(expect 400)");
  console.log("Bad id  ->", (await rank(event({ grounds: "nope" }))).statusCode, "(expect 400)");

  const f1 = (await refresh({ requestContext: {} })) as APIGatewayProxyStructuredResultV2;
  console.log("POST /refresh ->", f1.statusCode, f1.body);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
