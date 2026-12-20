import { describe, expect, it } from "vitest";
import { pm25ToAqi } from "../src/aqi";
import { distancePenalty, levelFromScore, scoreConfidence } from "../src/confidence";
import { forecastAt, type Forecast } from "../src/forecast";
import { assessGround, rankGrounds } from "../src/ranking";

const MIN = 60_000;
const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 20, 4, 30); // 10:00 IST

const ground = { id: "g", name: "Ground", area: "", lat: 28.6379, lon: 77.2432 };
const station = (id: string, dLat: number) => ({ id, name: id, lat: ground.lat + dLat, lon: ground.lon });
const reading = (stationId: string, pm25: number, ageMin: number) => ({
  stationId,
  pm25,
  measuredAt: NOW - ageMin * MIN,
});
const flatForecast = (pm: number): Forecast => ({
  cell: "x",
  fetchedAt: NOW,
  startMs: NOW - 24 * HOUR,
  pm25: Array(96).fill(pm),
});

describe("confidence", () => {
  it("fresh and close is High", () => expect(scoreConfidence(1, 10).level).toBe("High"));
  it("a distant station is never High, even if fresh", () => {
    expect(scoreConfidence(20, 0).level).toBe("Low");
    expect(scoreConfidence(8, 0).level).not.toBe("High");
  });
  it("a close but very old reading is not High", () => {
    expect(scoreConfidence(1, 600).level).toBe("Low");
  });
  it("level thresholds", () => {
    expect(levelFromScore(70)).toBe("High");
    expect(levelFromScore(69)).toBe("Medium");
    expect(levelFromScore(40)).toBe("Medium");
    expect(levelFromScore(39)).toBe("Low");
  });
  it("distance penalty grows with distance", () => {
    expect(distancePenalty(2)).toBeLessThan(distancePenalty(4));
    expect(distancePenalty(4)).toBeLessThan(distancePenalty(8));
  });
});

describe("aqi and forecast helpers", () => {
  it("converts PM2.5 at the NAQI breakpoints", () => {
    expect(pm25ToAqi(0)).toBe(0);
    expect(pm25ToAqi(30)).toBe(50);
    expect(pm25ToAqi(60)).toBe(100);
    expect(pm25ToAqi(250)).toBe(400);
  });
  it("interpolates the forecast and rejects gaps or out-of-range times", () => {
    const f: Forecast = { cell: "x", fetchedAt: 0, startMs: 0, pm25: [100, 200, null] };
    expect(forecastAt(f, HOUR / 2)).toBe(150);
    expect(forecastAt(f, 2 * HOUR)).toBeNull();
    expect(forecastAt(f, 9 * HOUR)).toBeNull();
  });
});

describe("station choice", () => {
  it("prefers a fresher station over a nearer but stale one, and says so", () => {
    const stations = [station("near", 0.005), station("far", 0.054)];
    const readings = [reading("near", 150, 600), reading("far", 150, 5)];
    const a = assessGround(ground, stations, readings, NOW)!;
    expect(a.station.stationId).toBe("far");
    expect(a.usedNearest).toBe(false);
    expect(a.nearest.name).toBe("near");
  });
  it("a distant, old reading is Low", () => {
    const a = assessGround(ground, [station("far", 0.225)], [reading("far", 150, 300)], NOW)!;
    expect(a.confidence).toBe("Low");
  });
  it("without any station, falls back to the model and is always Low", () => {
    const a = assessGround(ground, [], [], NOW, flatForecast(100))!;
    expect(a.method).toBe("model-only");
    expect(a.confidence).toBe("Low");
    expect(a.station.distanceKm).toBeNull();
  });
  it("without a station or a forecast there is nothing to show", () => {
    expect(assessGround(ground, [], [], NOW)).toBeNull();
  });
});

describe("ranking", () => {
  it("anchors the model forecast to the station reading", () => {
    // flat model of 50 vs a station reading of 100 => ratio 2 => every window estimates 100 ug/m3
    const r = rankGrounds(["g"], [ground], [station("s", 0.005)], [reading("s", 100, 60)], NOW, () => flatForecast(50));
    expect(r.windows[0].method).toBe("station+forecast");
    expect(r.windows[0].aqi).toBe(pm25ToAqi(100));
  });
  it("lists non-overlapping windows with sequential ranks", () => {
    const r = rankGrounds(["g"], [ground], [station("s", 0.005)], [reading("s", 120, 10)], NOW);
    const mine = r.windows.filter((w) => w.groundId === "g").sort((x, y) => x.start - y.start);
    for (let i = 1; i < mine.length; i++) expect(mine[i].start).toBeGreaterThanOrEqual(mine[i - 1].end);
    expect(r.windows.map((w) => w.rank)).toEqual(r.windows.map((_, i) => i + 1));
  });
  it("a low-confidence reading cannot win just because its raw AQI looks cleaner", () => {
    const a = { id: "a", name: "A", area: "", lat: 28.6379, lon: 77.2432 };
    const b = { id: "b", name: "B", area: "", lat: 27.5, lon: 77.0 };
    const stations = [
      { id: "sa", name: "sa", lat: 28.6429, lon: 77.2432 }, // 0.6 km from A
      { id: "sb", name: "sb", lat: 27.68, lon: 77.0 }, // ~20 km from B
    ];
    const readings = [reading("sa", 100, 5), reading("sb", 90, 5)]; // B looks cleaner on paper
    const r = rankGrounds(["a", "b"], [a, b], stations, readings, NOW);
    const g = Object.fromEntries(r.grounds.map((x) => [x.ground.id, x]));
    expect(g.b.confidence).toBe("Low");
    expect(r.windows[0].groundId).toBe("a");
  });
});
