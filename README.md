# Open Skies

Open Skies helps players and coaches in India choose where and when to play outdoors during
poor air quality. It finds sports grounds near you, estimates PM2.5-based air quality for
each one now and over the next 24 hours, and recommends the best two-hour practice window.

Every estimate comes with a confidence rating that explains how far away the monitoring
station is and how old its reading is, so a distant or stale station cannot make a ground
look cleaner than it is.

Live app: add your Amplify URL here after deployment.

## Features

- Finds cricket, football and running grounds from OpenStreetMap, or any sports ground.
- Place search and "use my location", limited to India.
- Per-ground verdict (Go, Caution, No-go), a 24-hour AQI outlook and the best practice window.
- Confidence rating (High, Medium, Low) with a plain explanation of the station used.
- Map view, comparison table, links to directions.
- Installable Progressive Web App for Android and iOS, with app icon, splash screen and
  full-screen mode.
- Offline support: the last results are kept on the device and shown with a clear
  "saved readings" label and their age.
- Saved favourite grounds.
- Light and dark themes.

## Architecture

The frontend is a static Next.js site hosted on AWS Amplify. The backend is serverless:
Amazon API Gateway in front of AWS Lambda functions, with Amazon DynamoDB as the data store
and Amazon EventBridge refreshing the data every 30 minutes. Details are in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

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

### Where AWS is used

| Layer | AWS service | What it does here |
|---|---|---|
| Hosting | AWS Amplify Hosting | Builds and serves the static PWA over HTTPS. |
| API | Amazon API Gateway (HTTP API) | Public REST-style endpoints, CORS and throttling. |
| Compute | AWS Lambda (5 functions) | Search, nearby grounds, ranking, refresh, catalog. |
| Data | Amazon DynamoDB | One on-demand table: readings, forecasts, catalog and search caches. |
| Scheduling | Amazon EventBridge | Triggers the refresh function every 30 minutes. |
| Observability | Amazon CloudWatch Logs | Logs for every function, kept for one week. |
| Infrastructure | AWS CDK / CloudFormation | Defines the whole backend as code (`infra/`). |

Design choice: users never trigger live calls to air-quality providers. The scheduled
refresh fills DynamoDB, and `/rank` only reads from it. External calls on the request path
are limited to one-off lookups for new areas (map grounds, place search and a model
forecast), and all of those results are cached.

## API

| Method and path | Purpose |
|---|---|
| `GET /nearby?lat&lon&radius&sport` | Sports grounds around a point (radius in metres, sport is `cricket`, `football`, `running` or `any`). |
| `POST /rank` | Ranks up to 30 places and returns verdicts, confidence and practice windows. |
| `GET /search?q` | Place search (India only). |
| `GET /grounds` | The seeded demo grounds. |
| `POST /refresh` | Refreshes cached readings now. |

## Data sources

OpenAQ (PM2.5 readings), Open-Meteo with the CAMS model (forecast), OpenStreetMap Overpass
(grounds), Nominatim (search) and OpenStreetMap tiles (map). How each one is used, the
licences and the scoring method are documented in [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).

## Repository layout

```
web/       Next.js 14 frontend (static export, PWA)
backend/   Lambda handlers, data ingestion, DynamoDB access, local scripts
shared/    Code used by both sides: AQI conversion, confidence and ranking, types, tests
infra/     AWS CDK app (stack: ClearWindowStack)
docs/      Architecture, data sources, demo script
amplify.yml, headers.yml   Amplify build and HTTP header configuration
```

## Setup

### Prerequisites

- Node.js 22 or later and npm
- AWS account, AWS CLI configured with credentials, and the AWS CDK (`npx cdk` is enough)
- Docker, only if you want to run the backend scripts against DynamoDB Local
- Optional: a free OpenAQ API key (https://explore.openaq.org). Without it the backend runs
  in mock mode with scripted demo readings and the app shows "Demo data".

### 1. Run the tests

```bash
cd shared
npm install
npm test
```

### 2. Try the backend locally (optional)

```bash
docker run -d -p 8000:8000 amazon/dynamodb-local
cd backend
npm install
source ./env.local.sh
npm run db:create
npm run db:seed
npm run test:local
```

### 3. Deploy the backend to AWS

```bash
cd infra
npm install
npm run bootstrap     # once per account and region
npm run deploy        # prints ApiUrl and TableName, and writes ../cdk-outputs.json
```

To use real readings, put `OPENAQ_API_KEY=your-key` in `backend/.env` before deploying.
The stack is deployed to `ap-southeast-2` (set in `infra/bin/app.ts`).

Load the station catalog into the deployed table (use the `TableName` output, and do not set
`DYNAMODB_ENDPOINT`):

```bash
cd backend
export AWS_REGION=ap-southeast-2
export TABLE_NAME=<TableName from the deploy output>
npm run db:seed
```

With an OpenAQ key you can then link the seeded stations to OpenAQ and pull live readings:

```bash
npm run db:map
npm run db:refresh
```

### 4. Run the frontend

```bash
cd web
npm install
cp .env.example .env.local     # set NEXT_PUBLIC_API_URL to the ApiUrl from step 3
npm run dev                    # http://localhost:3000
```

`NEXT_PUBLIC_API_URL` is read at build time. After changing it, rebuild.

### 5. Build and test the PWA

The service worker is only registered in production builds.

```bash
cd web
npm run build                  # static export to web/out
npx serve out -l 3000
```

Open http://localhost:3000 in Chrome. Use DevTools, Application tab, to check the manifest,
the service worker and offline behaviour.

### 6. Deploy the frontend to Amplify

Connect the repository in the AWS Amplify console (region `ap-southeast-2`). Amplify reads
`amplify.yml` and builds the `web` app. Set these environment variables in Amplify:

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_API_URL` | ApiUrl from the backend deploy, no trailing slash |
| `AMPLIFY_MONOREPO_APP_ROOT` | `web` |

`amplify.yml` also sets headers so that `sw.js` is never cached by the browser (so updates
reach users) and build assets are cached for a year.

## Configuration

| Variable | Where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `web/.env.local`, Amplify | Base URL of the API Gateway endpoint. |
| `OPENAQ_API_KEY` | `backend/.env` (read at deploy time) | Enables live OpenAQ data. Stored as a Lambda environment variable, never sent to the browser. |
| `DATA_SOURCE` | Lambda environment | `openaq` when a key is present, otherwise `mock`. Set automatically by the stack. |
| `TABLE_NAME` | Lambda environment, scripts | DynamoDB table name. |
| `DYNAMODB_ENDPOINT` | Local scripts only | Points the SDK at DynamoDB Local. |

## Progressive Web App

- `web/public/manifest.webmanifest` defines name, colours, display mode and icons.
- `web/public/sw.js` caches the application shell so the app opens without a connection.
- `web/src/lib/offlineCache.ts` stores the last result per search on the device. When the
  network fails, the app shows it with a banner stating how old it is, and moves every
  station age forward so the numbers stay honest. Hours and windows already in the past are
  hidden.
- `web/src/lib/favourites.ts` stores saved grounds on the device.
- `npm run icons` in `web/` regenerates the icons and iOS launch screens from one SVG.

Known limits: map tiles are not cached, so the map is blank offline (markers still appear),
and launch screens are provided for iPhones only.

## Operations

- API throttling is 10 requests per second (burst 20). There is no authentication, and CORS
  is open to any origin. Add auth before any production use.
- The table and log groups use the DESTROY removal policy, so `npm run destroy` in `infra/`
  removes everything.
- Estimates are a planning aid and not medical advice.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| "Can't reach the server" | `NEXT_PUBLIC_API_URL` is missing or still the placeholder, or the app was not rebuilt after changing it. |
| Old version still showing after a deploy | A previous service worker is serving cached files. Unregister it in DevTools, Application tab, and clear site data. |
| "Demo data" label | The backend is in mock mode. Deploy with `OPENAQ_API_KEY` set. |
| First search in a new area is slow | The first lookup queries OpenStreetMap and discovers stations. Results are cached afterwards. |
| No grounds found | The area is not mapped in OpenStreetMap. Try "Any sports ground" or a larger radius. |

## Attribution

Grounds and place search: OpenStreetMap contributors (ODbL). Station data: OpenAQ.
Forecast: Copernicus Atmosphere Monitoring Service (CAMS) via Open-Meteo.com (CC BY 4.0).
