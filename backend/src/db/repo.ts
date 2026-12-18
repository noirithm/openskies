import { GetCommand, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import type { Ground, Reading, Station } from "@shared/types";
import { ddb } from "./client";
import { key, TABLE_NAME } from "./keys";

export type RefreshStatus = {
  lastRefreshAt: number;
  source: string;
  stationsRequested: number;
  stationsUpdated: number;
};

async function queryPartition<T>(pk: string, skPrefix: string): Promise<T[]> {
  const items: T[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const res = await ddb.send(
      new QueryCommand({
        TableName: TABLE_NAME,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
        ExpressionAttributeValues: { ":pk": pk, ":sk": skPrefix },
        ExclusiveStartKey: startKey,
      })
    );
    items.push(...((res.Items ?? []) as T[]));
    startKey = res.LastEvaluatedKey;
  } while (startKey);
  return items;
}

export async function listGrounds(): Promise<Ground[]> {
  const items = await queryPartition<Ground>("CATALOG", "GROUND#");
  return items.map(({ id, name, area, lat, lon }) => ({ id, name, area, lat, lon }));
}

export async function listStations(): Promise<Station[]> {
  const items = await queryPartition<Station>("CATALOG", "STATION#");
  return items.map(({ id, name, lat, lon }) => ({ id, name, lat, lon }));
}

export async function listLatestReadings(): Promise<Reading[]> {
  const items = await queryPartition<Reading>("LATEST", "STATION#");
  return items.map(({ stationId, pm25, measuredAt }) => ({ stationId, pm25, measuredAt }));
}

export async function putCatalog(grounds: Ground[], stations: Station[]): Promise<void> {
  // Tiny dataset, so plain parallel puts are fine (no batching needed).
  await Promise.all([
    ...grounds.map((g) =>
      ddb.send(new PutCommand({ TableName: TABLE_NAME, Item: { ...key.ground(g.id), entity: "GROUND", ...g } }))
    ),
    ...stations.map((s) =>
      ddb.send(new PutCommand({ TableName: TABLE_NAME, Item: { ...key.station(s.id), entity: "STATION", ...s } }))
    ),
  ]);
}

// Stores the newest reading per station. An older reading never overwrites a newer one.
// Returns how many stations were actually updated.
export async function putReadings(readings: Reading[], source: string, fetchedAt: number): Promise<number> {
  let written = 0;
  await Promise.all(
    readings.map(async (r) => {
      try {
        await ddb.send(
          new PutCommand({
            TableName: TABLE_NAME,
            Item: { ...key.latest(r.stationId), entity: "READING", ...r, source, fetchedAt },
            ConditionExpression: "attribute_not_exists(measuredAt) OR measuredAt <= :m",
            ExpressionAttributeValues: { ":m": r.measuredAt },
          })
        );
        written++;
      } catch (err) {
        if ((err as { name?: string }).name !== "ConditionalCheckFailedException") throw err;
      }
    })
  );
  return written;
}

export async function getRefreshStatus(): Promise<RefreshStatus | null> {
  const res = await ddb.send(new GetCommand({ TableName: TABLE_NAME, Key: key.refresh }));
  return (res.Item as RefreshStatus | undefined) ?? null;
}

export async function putRefreshStatus(status: RefreshStatus): Promise<void> {
  await ddb.send(new PutCommand({ TableName: TABLE_NAME, Item: { ...key.refresh, entity: "STATUS", ...status } }));
}
