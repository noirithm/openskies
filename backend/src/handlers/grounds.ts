import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { listGrounds } from "../db/repo";
import { json } from "./http";

// GET /grounds
export const handler = async (_event: APIGatewayProxyEventV2) => {
  try {
    const grounds = await listGrounds();
    return json(200, { grounds }, "public, max-age=300");
  } catch (err) {
    console.error("grounds failed", err);
    return json(500, { error: "Could not load grounds" });
  }
};
