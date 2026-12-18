import type { Reading } from "../types";

// pm25 in ug/m3, ageMin = how long ago the station last reported.
// Ages are relative to "now" so the demo always shows realistic freshness.
const MOCK = [
  { stationId: "ito", pm25: 185, ageMin: 12 },
  { stationId: "mandir-marg", pm25: 190, ageMin: 25 },
  { stationId: "ashok-vihar", pm25: 160, ageMin: 210 }, // close to DU but stale
  { stationId: "lodhi-road", pm25: 175, ageMin: 20 },
  { stationId: "rk-puram", pm25: 95, ageMin: 540 }, // close to IIT-D but ~9 h old
  { stationId: "anand-vihar", pm25: 240, ageMin: 10 },
  { stationId: "noida-125", pm25: 205, ageMin: 190 }, // far from Greater Noida and old
];

export function getMockReadings(now: number): Reading[] {
  return MOCK.map((m) => ({
    stationId: m.stationId,
    pm25: m.pm25,
    measuredAt: now - m.ageMin * 60_000,
  }));
}
