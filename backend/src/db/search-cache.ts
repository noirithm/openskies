import { GetCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "./client";
import { TABLE_NAME } from "./keys";

const cacheKey = (q: string) => ({ PK: "GEOCACHE", SK: `Q#${q}` });

export async function getCachedSearch<T>(q: string, maxAgeMs: number): Promise<T | null> {
  const res = await ddb.send(new GetCommand({ TableName: TABLE_NAME, Key: cacheKey(q) }));
  const item = res.Item as { results: T; cachedAt: number } | undefined;
  return item && Date.now() - item.cachedAt < maxAgeMs ? item.results : null;
}

export async function putCachedSearch<T>(q: string, results: T): Promise<void> {
  await ddb.send(
    new PutCommand({ TableName: TABLE_NAME, Item: { ...cacheKey(q), entity: "GEOCACHE", results, cachedAt: Date.now() } })
  );
}

// One shared gate for the whole app: at most one upstream geocoder call per second.
export async function acquireGate(now: number, minGapMs = 1100): Promise<boolean> {
  try {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { PK: "META", SK: "NOMINATIM_GATE" },
        UpdateExpression: "SET lastCallAt = :now",
        ConditionExpression: "attribute_not_exists(lastCallAt) OR lastCallAt <= :cutoff",
        ExpressionAttributeValues: { ":now": now, ":cutoff": now - minGapMs },
      })
    );
    return true;
  } catch (err) {
    if ((err as { name?: string }).name === "ConditionalCheckFailedException") return false;
    throw err;
  }
}
