import type { Forecast } from "@shared/forecast";
import { GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { Ground, Reading, Station } from "@shared/types";
import { ddb } from "./client";
import { key, TABLE_NAME } from "./keys";

export type StationMapping = Station & { openaqLocationId?: number; pm25SensorId?: number; dynamic?: boolean; cell?: string };

export type RefreshStatus = {
  lastRefreshAt: number;
  source: string;
  stationsRequested: number;
  stationsUpdated: number;
  stationsFailed?: number;
  forecastsUpdated?: number;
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

export async function listStationMappings(): Promise<StationMapping[]> {
  const items = await queryPartition<StationMapping>("CATALOG", "STATION#");
  return items.map(({ id, name, lat, lon, openaqLocationId, pm25SensorId, dynamic, cell }) => ({
    id, name, lat, lon, openaqLocationId, pm25SensorId, dynamic, cell,
  }));
}

export async function setStationMapping(id: string, openaqLocationId: number, pm25SensorId: number) {
  await ddb.send(
    new UpdateCommand({
      TableName: TABLE_NAME,
      Key: key.station(id),
      UpdateExpression: "SET openaqLocationId = :l, pm25SensorId = :s",
      ConditionExpression: "attribute_exists(PK)",
      ExpressionAttributeValues: { ":l": openaqLocationId, ":s": pm25SensorId },
    })
  );
}

export async function listLatestReadings(): Promise<Reading[]> {
  const items = await queryPartition<Reading>("LATEST", "STATION#");
  return items.map(({ stationId, pm25, measuredAt, source }) => ({ stationId, pm25, measuredAt, source }));
}

export async function putCatalog(grounds: Ground[], stations: Station[]): Promise<void> {
  await Promise.all([
    ...grounds.map((g) =>
      ddb.send(new PutCommand({ TableName: TABLE_NAME, Item: { ...key.ground(g.id), entity: "GROUND", ...g } }))
    ),
    ...stations.map((s) =>
      ddb.send(new PutCommand({ TableName: TABLE_NAME, Item: { ...key.station(s.id), entity: "STATION", ...s } }))
    ),
  ]);
}

// Stores the newest reading per station. An older reading never overwrites a newer one,
// except that real data always replaces seeded "mock" data. Returns how many were written.
export async function putReadings(readings: Reading[], source: string, fetchedAt: number): Promise<number> {
  let written = 0;
  await Promise.all(
    readings.map(async (r) => {
      try {
        await ddb.send(
          new PutCommand({
            TableName: TABLE_NAME,
            Item: { ...key.latest(r.stationId), entity: "READING", ...r, source, fetchedAt },
            ConditionExpression: "attribute_not_exists(measuredAt) OR measuredAt <= :m OR #src = :mock",
            ExpressionAttributeNames: { "#src": "source" },
            ExpressionAttributeValues: { ":m": r.measuredAt, ":mock": "mock" },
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

// ---- Dynamic coverage: stations discovered on demand for places users search ----
export type Area = { discoveredAt: number; lastRequestedAt: number; stationCount: number };
const areaKey = (cell: string) => ({ PK: "META", SK: `AREA#${cell}` });

export async function getArea(cell: string): Promise<Area | null> {
  const res = await ddb.send(new GetCommand({ TableName: TABLE_NAME, Key: areaKey(cell) }));
  return (res.Item as Area | undefined) ?? null;
}

export async function putArea(cell: string, area: Area): Promise<void> {
  await ddb.send(new PutCommand({ TableName: TABLE_NAME, Item: { ...areaKey(cell), entity: "AREA", ...area } }));
}

export async function touchArea(cell: string, now: number): Promise<void> {
  await ddb.send(
    new UpdateCommand({
      TableName: TABLE_NAME,
      Key: areaKey(cell),
      UpdateExpression: "SET lastRequestedAt = :n",
      ConditionExpression: "attribute_exists(PK)",
      ExpressionAttributeValues: { ":n": now },
    })
  );
}

export async function listActiveCells(since: number): Promise<Set<string>> {
  const items = await queryPartition<{ SK: string; lastRequestedAt: number }>("META", "AREA#");
  return new Set(items.filter((i) => i.lastRequestedAt >= since).map((i) => i.SK.replace("AREA#", "")));
}

export async function upsertStation(s: StationMapping): Promise<void> {
  await ddb.send(new PutCommand({ TableName: TABLE_NAME, Item: { ...key.station(s.id), entity: "STATION", ...s } }));
}

// ---- Cached air-quality model forecasts, one item per ~25 km cell ----
export type ForecastItem = Forecast & { lat: number; lon: number; lastRequestedAt: number };
const fcKey = (cell: string) => ({ PK: "FORECAST", SK: `CELL#${cell}` });

export async function getForecastItem(cell: string): Promise<ForecastItem | null> {
  const res = await ddb.send(new GetCommand({ TableName: TABLE_NAME, Key: fcKey(cell) }));
  return (res.Item as ForecastItem | undefined) ?? null;
}

export async function putForecastItem(item: ForecastItem): Promise<void> {
  await ddb.send(new PutCommand({ TableName: TABLE_NAME, Item: { ...fcKey(item.cell), entity: "FORECAST", ...item } }));
}

export async function touchForecast(cell: string, now: number): Promise<void> {
  await ddb.send(
    new UpdateCommand({
      TableName: TABLE_NAME,
      Key: fcKey(cell),
      UpdateExpression: "SET lastRequestedAt = :n",
      ConditionExpression: "attribute_exists(PK)",
      ExpressionAttributeValues: { ":n": now },
    })
  );
}

export async function listForecastItems(): Promise<ForecastItem[]> {
  return queryPartition<ForecastItem>("FORECAST", "CELL#");
}
