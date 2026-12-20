"use client";

import { useCallback, useEffect, useState } from "react";
import ComparisonTable from "@/components/ComparisonTable";
import GroundCard from "@/components/GroundCard";
import NearbyMap from "@/components/NearbyMap";
import PlaceSearch from "@/components/PlaceSearch";
import { fetchNearby, fetchRanking, refreshData, type Sport } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import type { Ground, RankingResponse } from "@shared/types";

type Center = { lat: number; lon: number; name: string };

const SPORTS: { id: Sport; label: string }[] = [
  { id: "cricket", label: "Cricket" },
  { id: "football", label: "Football" },
  { id: "running", label: "Running track" },
  { id: "any", label: "Any sports ground" },
];
const RADII = [2, 5, 10, 20];
const STORAGE_KEY = "caw:center";
const MAX_RANKED = 20;

export default function Home() {
  const [center, setCenter] = useState<Center | null>(null);
  const [sport, setSport] = useState<Sport>("cricket");
  const [radiusKm, setRadiusKm] = useState(5);
  const [data, setData] = useState<RankingResponse | null>(null);
  const [phase, setPhase] = useState<"idle" | "grounds" | "air">("idle");
  const [error, setError] = useState<string | null>(null);
  const [empty, setEmpty] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  // restore the last location (a per-device convenience)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const c = JSON.parse(raw) as Center;
      if (Number.isFinite(c.lat) && Number.isFinite(c.lon)) setCenter(c);
    } catch {
      /* storage unavailable: fine */
    }
  }, []);

  const pickCenter = useCallback((p: Ground) => {
    const c = { lat: p.lat, lon: p.lon, name: p.name };
    setCenter(c);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(c));
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!center) return;
    let cancelled = false;
    (async () => {
      setError(null);
      setEmpty(false);
      setNotice(null);
      setPhase("grounds");
      try {
        const nearby = await fetchNearby(center, radiusKm, sport);
        if (cancelled) return;
        if (nearby.length === 0) {
          setData(null);
          setEmpty(true);
          return;
        }
        setPhase("air");
        const r = await fetchRanking(nearby.slice(0, MAX_RANKED));
        if (cancelled) return;
        setData(r);
        setSelectedId(r.grounds[0]?.ground.id ?? null);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Something went wrong");
      } finally {
        if (!cancelled) setPhase("idle");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [center, sport, radiusKm, tick]);

  const checkHere = async () => {
    if (!center) return;
    setPhase("air");
    setError(null);
    try {
      const r = await fetchRanking([
        { id: `p_${center.lat.toFixed(3)}_${center.lon.toFixed(3)}`, name: center.name, area: "", lat: center.lat, lon: center.lon, distanceKm: 0 },
      ]);
      setData(r);
      setEmpty(false);
      setSelectedId(r.grounds[0]?.ground.id ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setPhase("idle");
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    setNotice(null);
    try {
      const r = await refreshData();
      setNotice(r.skipped ? r.reason ?? "Data is already fresh." : `Updated ${r.stationsUpdated ?? 0} stations.`);
      setTick((t) => t + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Refresh failed");
    } finally {
      setRefreshing(false);
    }
  };

  const select = (id: string) => {
    setSelectedId(id);
    document.getElementById(`card-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const loading = phase !== "idle";

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <header>
        <h1 className="text-3xl font-bold text-slate-900">Clear Air Window</h1>
        <p className="mt-1 text-slate-600">
          Find sports grounds near you and see whether the air is good to play in, now and over the next 24 hours.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Where are you?</h2>
        <PlaceSearch onAdd={pickCenter} disabled={false} />
        {center && (
          <p className="text-sm text-slate-600">
            Showing grounds near <span className="font-medium">{center.name}</span>
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {SPORTS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSport(s.id)}
              className={`rounded-full border px-3 py-1 text-sm ${
                sport === s.id ? "border-sky-600 bg-sky-600 text-white" : "border-slate-300 bg-white text-slate-700"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          <span>Within</span>
          {RADII.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRadiusKm(r)}
              className={`rounded-full border px-3 py-1 ${
                radiusKm === r ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700"
              }`}
            >
              {r} km
            </button>
          ))}
        </div>
      </section>

      {!center && (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-slate-500">
          Tap <span className="font-medium">Use my location</span>, or search for your city or area, to find
          grounds near you.
        </p>
      )}

      {loading && (
        <p className="animate-pulse text-slate-500">
          {phase === "grounds"
            ? "Finding grounds on the map… (the first lookup in a new area can take a few seconds)"
            : "Checking air quality…"}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-rose-50 p-4 text-rose-800">
          {error}
        </p>
      )}
      {notice && <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-800">{notice}</p>}

      {empty && !loading && center && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-slate-800">
            No {sport === "any" ? "sports grounds" : `${sport} grounds`} are mapped within {radiusKm} km in
            OpenStreetMap.
          </p>
          <p className="text-sm text-slate-600">
            Try &quot;Any sports ground&quot; or a larger radius, or check the air right where you are.
          </p>
          <button
            type="button"
            onClick={checkHere}
            className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white"
          >
            Check air quality at this spot
          </button>
        </div>
      )}

      {data && !loading && center && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p
              className={`rounded-lg px-3 py-2 text-xs ${
                data.dataSource === "mock" ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"
              }`}
            >
              {data.dataSource === "mock" ? "Demo data." : "Live station data."}
              {data.lastRefreshAt
                ? ` Checked for new readings ${timeAgo((data.generatedAt - data.lastRefreshAt) / 60_000)}.`
                : ""}
            </p>
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 disabled:opacity-40"
            >
              {refreshing ? "Refreshing…" : "Refresh data"}
            </button>
          </div>

          {data.grounds.length > 0 && (
            <NearbyMap center={center} grounds={data.grounds} selectedId={selectedId} onSelect={select} />
          )}

          {data.unavailable.length > 0 && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
              No air-quality data at all for: {data.unavailable.join(", ")}.
            </p>
          )}

          <ol className="space-y-3">
            {data.grounds.map((g) => (
              <GroundCard
                key={g.ground.id}
                g={g}
                now={data.generatedAt}
                selected={g.ground.id === selectedId}
                onSelect={() => setSelectedId(g.ground.id)}
              />
            ))}
          </ol>

          <details className="rounded-xl border border-slate-200 bg-white p-3">
            <summary className="cursor-pointer text-sm font-medium text-slate-800">Compare all in a table</summary>
            <div className="mt-3">
              <ComparisonTable grounds={data.grounds} now={data.generatedAt} />
            </div>
          </details>

          <p className="text-xs text-slate-500">
            Grounds are sorted best-first for right now, with a penalty for low-confidence readings so a distant
            or stale station cannot win by looking clean. Estimates combine a model forecast with the latest
            station reading and are a planning aid, not medical advice.
          </p>
        </section>
      )}

      <footer className="border-t border-slate-200 pt-4 text-xs text-slate-400">
        Grounds and place search: © OpenStreetMap contributors. Station data: OpenAQ. Forecast: Copernicus
        Atmosphere Monitoring Service (CAMS) via Open-Meteo.com (CC BY 4.0).
      </footer>
    </main>
  );
}
