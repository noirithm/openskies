# Data sources

Open Skies combines five external sources. All of them are free to use, and attribution is
shown in the app footer.

| Source | Used for | Called by | Licence / terms |
|---|---|---|---|
| OpenAQ API v3 | Latest PM2.5 readings from ground monitoring stations, and discovery of stations in an area | `RefreshFn`, `NearbyFn` | Open data. Requires a free API key. |
| Open-Meteo Air Quality API (CAMS global model) | Hourly PM2.5 model forecast, 1 day back and 3 days ahead | `RankFn`, `RefreshFn` | CC BY 4.0. Free for non-commercial use. |
| OpenStreetMap Overpass API | Sports grounds (pitches, stadiums, sports centres, tracks) around a point | `NearbyFn` | ODbL. Public servers, results cached 14 days. |
| OpenStreetMap Nominatim | Place name search (India only) | `SearchFn` | ODbL. Usage policy limits to 1 request per second, enforced by a DynamoDB gate. |
| OpenStreetMap tile server | Map background in the browser | Browser (Leaflet) | ODbL, attribution required. |

## How each source is used

### OpenAQ (measurements)

- Only the PM2.5 parameter is used.
- Stations that have not reported for 14 days are ignored.
- Each station keeps its latest reading and the time it was measured. That time drives the
  "last reported" label and the age penalty.
- Without an `OPENAQ_API_KEY` the backend runs in mock mode with scripted demo readings, and
  the app says "Demo data".

### Open-Meteo / CAMS (forecast)

- One forecast is cached per 0.25 degree grid cell (about 25 km), because the model grid is
  coarse.
- Forecasts are served from cache for up to 6 hours and re-fetched by the scheduled job
  after 3 hours.
- If no station is usable, the model value alone is used, and the result is always marked
  Low confidence.

### OpenStreetMap (grounds and search)

- Ground discovery uses the `leisure` tags `pitch`, `stadium`, `sports_centre` and `track`,
  filtered by the `sport` tag for cricket, football and running.
- Results depend on how well OpenStreetMap is mapped in that area. The app tells the user
  when nothing is mapped within the chosen radius.
- Requests identify the app with a User-Agent header, as the services require.

## Calculations

### AQI

PM2.5 in ug/m3 is converted to the Indian National AQI sub-index using the standard
breakpoints (0-30, 30-60, 60-90, 90-120, 120-250, 250+), with linear interpolation. Only the
PM2.5 sub-index is computed. Other pollutants are not included.

### Verdict

| AQI | Verdict |
|---|---|
| up to 200 | Go (with a note for people with asthma above 100) |
| 201 to 300 | Caution |
| above 300 | No-go |

### Confidence

Confidence starts at 100 and loses points for distance and age of the station reading.

- Distance penalty: 3 points per km up to 3 km, steeper to 5 km, then heavy, capped at 85.
- Age penalty: none up to 30 minutes, up to 15 points by 2 hours, then heavy, capped at 60.
- Stations further than 30 km are not used.
- Levels: High is 70 or more, Medium is 40 to 69, Low is below 40.
- The station with the best confidence score is used, not simply the closest one.

### Hourly estimate

1. Station plus forecast: the model's hourly shape is scaled by the ratio between the latest
   station reading and the model value at the same time (ratio limited to 0.3 - 4).
2. Station plus typical daily pattern: used when no forecast is available.
3. Model only: used when no station is within 30 km.

### Practice windows

Two-hour windows starting between 06:00 and 17:00 IST are scored. Each window gets a
forecast-uncertainty penalty that grows with how far ahead it is. Windows are ranked by a
risk-adjusted AQI: AQI plus 0.8 times (100 minus confidence score), so a low-confidence
reading cannot win by looking clean.

## Limitations

- India only (the API rejects coordinates outside the country).
- PM2.5 only.
- Quality depends on station coverage and on OpenStreetMap mapping.
- Estimates are a planning aid, not medical advice.
