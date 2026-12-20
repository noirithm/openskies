# Architecture

Open Skies is a static Progressive Web App served by AWS Amplify Hosting. It talks to a
serverless API on AWS (API Gateway, Lambda, DynamoDB). A scheduled job keeps a DynamoDB cache
of air-quality readings fresh, so user requests never wait on slow third-party services.

## System diagram

```mermaid
flowchart TB
  subgraph CLIENT["Client device"]
    PWA["Open Skies PWA<br/>Next.js static export<br/>service worker + local storage"]
  end

  subgraph AWS["AWS (region ap-southeast-2)"]
    AMP["AWS Amplify Hosting<br/>serves the static site"]
    APIGW["Amazon API Gateway<br/>HTTP API<br/>throttled, CORS enabled"]

    subgraph LAMBDAS["AWS Lambda (Node.js, arm64)"]
      NEARBY["NearbyFn<br/>GET /nearby"]
      RANK["RankFn<br/>GET and POST /rank"]
      SEARCH["SearchFn<br/>GET /search"]
      GROUNDS["GroundsFn<br/>GET /grounds"]
      REFRESH["RefreshFn<br/>POST /refresh"]
    end

    DDB[("Amazon DynamoDB<br/>single table, on-demand")]
    EB["Amazon EventBridge rule<br/>every 30 minutes"]
    CW["Amazon CloudWatch Logs"]
  end

  subgraph EXT["External data sources"]
    OAQ["OpenAQ v3<br/>PM2.5 station readings"]
    OM["Open-Meteo<br/>CAMS PM2.5 forecast"]
    OVP["OpenStreetMap Overpass<br/>sports grounds"]
    NOM["OpenStreetMap Nominatim<br/>place search"]
    TILES["OpenStreetMap tile server<br/>map tiles"]
  end

  PWA -->|"loads app"| AMP
  PWA -->|"HTTPS JSON"| APIGW
  PWA -->|"map tiles"| TILES

  APIGW --> NEARBY
  APIGW --> RANK
  APIGW --> SEARCH
  APIGW --> GROUNDS
  APIGW --> REFRESH

  NEARBY <--> DDB
  RANK <--> DDB
  SEARCH <--> DDB
  GROUNDS --> DDB
  REFRESH <--> DDB

  EB -->|"scheduled invoke"| REFRESH

  NEARBY -->|"cache miss"| OVP
  NEARBY -->|"station discovery"| OAQ
  SEARCH -->|"cache miss"| NOM
  RANK -->|"forecast cache miss"| OM
  REFRESH --> OAQ
  REFRESH --> OM

  LAMBDAS -.->|"logs"| CW

  classDef client fill:#e3f2fd,stroke:#1565c0,stroke-width:2px,color:#0d1b2a;
  classDef host fill:#fff3e0,stroke:#e65100,stroke-width:2px,color:#0d1b2a;
  classDef compute fill:#fff8e1,stroke:#ef6c00,stroke-width:2px,color:#0d1b2a;
  classDef store fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px,color:#0d1b2a;
  classDef ops fill:#f3e5f5,stroke:#6a1b9a,stroke-width:2px,color:#0d1b2a;
  classDef ext fill:#eceff1,stroke:#455a64,stroke-width:2px,color:#0d1b2a;

  class PWA client;
  class AMP,APIGW host;
  class NEARBY,RANK,SEARCH,GROUNDS,REFRESH compute;
  class DDB store;
  class EB,CW ops;
  class OAQ,OM,OVP,NOM,TILES ext;
```

Colour key: blue is the client, orange is AWS hosting and entry points, yellow is compute
(Lambda), green is storage (DynamoDB), purple is scheduling and logging, grey is third-party
services outside AWS.

## AWS services and what each one does

| AWS service | Resource in the CDK stack | Role in Open Skies |
|---|---|---|
| AWS Amplify Hosting | Created outside CDK (console or CLI) | Hosts the static PWA built from `web/` and serves it over HTTPS. |
| Amazon API Gateway (HTTP API) | `HttpApi` named `clearwindow-api` | Public entry point. Routes `/nearby`, `/rank`, `/search`, `/grounds`, `/refresh`. Open CORS, throttled to 10 requests per second (burst 20). |
| AWS Lambda | `GroundsFn`, `RankFn`, `NearbyFn`, `SearchFn`, `RefreshFn` | Business logic. Node.js on arm64, 256 MB, bundled with esbuild together with the shared ranking code. |
| Amazon DynamoDB | `Table` (PK + SK, on-demand billing) | Single table holding the station catalog, latest readings, cached forecasts, cached place and ground searches, discovery areas and refresh status. |
| Amazon EventBridge | `RefreshSchedule` rule | Invokes `RefreshFn` every 30 minutes so the cache stays warm. |
| Amazon CloudWatch Logs | One log group per Lambda | Application logs, retained for one week. |
| AWS CDK (CloudFormation) | `infra/` | Defines and deploys all backend resources. Stack name `ClearWindowStack`. |

## Request flows

### Finding grounds and ranking them

1. The PWA calls `GET /nearby` with a latitude, longitude, radius and sport.
2. `NearbyFn` looks for a cached Overpass result in DynamoDB. On a miss it queries
   OpenStreetMap Overpass and stores the result for 14 days. In parallel it makes sure the
   area has known OpenAQ stations (discovery, at most once a week per roughly 11 km cell).
3. The PWA sends the returned grounds to `POST /rank`.
4. `RankFn` reads the latest cached readings from DynamoDB, loads a cached model forecast
   (fetching one from Open-Meteo only if the area has none), runs the shared ranking code
   and returns scores, confidence and best practice windows.

### Keeping data fresh

1. EventBridge invokes `RefreshFn` every 30 minutes (the app's Refresh button calls the same
   function).
2. `RefreshFn` refreshes model forecasts, then fetches the latest PM2.5 reading for each
   active station from OpenAQ and writes them to DynamoDB.
3. Only stations near areas that users asked about in the last 72 hours are refreshed.

### Offline use

The service worker caches the application shell. The app itself stores the last successful
ranking for each search in browser local storage and labels it as saved when the network is
unavailable, with all station ages moved forward to the current time.

## DynamoDB layout

One table, partition key `PK`, sort key `SK`, on-demand billing.

| PK | SK | Content |
|---|---|---|
| `CATALOG` | `GROUND#<id>` | Seed grounds (Delhi-NCR demo set) |
| `CATALOG` | `STATION#<id>` | Station catalog and OpenAQ mapping |
| `LATEST` | `STATION#<id>` | Most recent PM2.5 reading per station |
| `META` | `REFRESH` | Time and result of the last refresh |
| `META` | `NOMINATIM_GATE` | Rate gate: at most one Nominatim call per 1.1 seconds, app wide |
| `GEOCACHE` | `Q#<query>` | Cached place searches and nearby-ground searches |

Forecast and discovery-area records follow the same single-table pattern (see
`backend/src/db/repo.ts`).
