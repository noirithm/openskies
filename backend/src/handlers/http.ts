import type { APIGatewayProxyStructuredResultV2 } from "aws-lambda";

// CORS is configured on API Gateway (commit 3), not here.
export const json = (
  statusCode: number,
  body: unknown,
  cacheControl = "no-store"
): APIGatewayProxyStructuredResultV2 => ({
  statusCode,
  headers: { "Content-Type": "application/json", "Cache-Control": cacheControl },
  body: JSON.stringify(body),
});
