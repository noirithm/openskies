"use client";

import { useEffect, useState } from "react";
import ComparisonTable from "@/components/ComparisonTable";
import GroundPicker from "@/components/GroundPicker";
import PlaceSearch from "@/components/PlaceSearch";
import WindowCard from "@/components/WindowCard";
import { fetchRanking, refreshData } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import { GROUNDS } from "@shared/data/grounds";
import type { Ground, RankingResponse } from "@shared/types";

const MAX_PLACES = 4;
const TOP_N = 6;

export default function Home() {
  const [places, setPlaces] = useState<Ground[]>(() =>
    GROUNDS.filter((g) => ["kotla", "du-north", "jln"].includes(g.id))
  );
  const [data, setData] = useState<RankingResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [tick, setTick] = useState(0);

  const placesKey = places.map((p) => p.id).join("|");

  useEffect(() => {
    if (places.length === 0) {
      setData(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchRanking(places)
      .then((r) => !cancelled && setData(r))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Something went wrong"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placesKey, tick]);

  const addPlace = (p: Ground) => {
    setNotice(null);
    setPlaces((cur) => {
      if (cur.some((x) => x.id === p.id)) return cur;
      if (cur.length >= MAX_PLACES) {
        setNotice(`You can compare up to ${MAX_PLACES} places. Remove one first.`);
        return cur;
      }
      return [...cur, p];
    });
  };

  const removePlace = (id: string) => setPlaces((cur) => cur.filter((p) => p.id !== id));

  const togglePreset = (id: string) => {
    const g = GROUNDS.find((x) => x.id === id);
    if (!g) return;
    if (places.some((p) => p.id === id)) removePlace(id);
    else addPlace(g);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    setNotice(null);
    setError(null);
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

  const byId = Object.fromEntries((data?.grounds ?? []).map((g) => [g.ground.id, g]));
  const windows = data ? (showAll ? data.windows : data.windows.slice(0, TOP_N)) : [];
  const busy = loading || refreshing;

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-8">
      <header>
        <h1 className="text-3xl font-bold text-slate-900">Clear Air Window</h1>
        <p className="mt-1 text-slate-600">
          Find the least-polluted practice slot in the next 24 hours, anywhere in India, and see how
          much to trust each reading.
        </p>
      </header>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-semibold text-slate-900">1. Choose places</h2>
          <span className="text-sm text-slate-500">
            {places.length}/{MAX_PLACES} selected
          </span>
        </div>

        <PlaceSearch onAdd={addPlace} disabled={places.length >= MAX_PLACES} />

        {places.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {places.map((p) => (
              <li
                key={p.id}
                className="flex items-center gap-1 rounded-full border border-sky-300 bg-sky-50 py-1 pl-3 pr-1 text-sm text-sky-900"
              >
                <span className="max-w-[16rem] truncate">{p.name}</span>
                <button
                  type="button"
                  onClick={() => removePlace(p.id)}
                  aria-label={`Remove ${p.name}`}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-sky-700 hover:bg-sky-100"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}

        <p className="pt-2 text-sm font-medium text-slate-700">Popular Delhi-NCR grounds</p>
        <GroundPicker
          grounds={GROUNDS}
          selected={places.map((p) => p.id)}
          max={MAX_PLACES}
          onToggle={togglePreset}
        />
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900">2. Best practice windows</h2>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTick((t) => t + 1)}
              disabled={busy || places.length === 0}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 disabled:opacity-40"
            >
              Recalculate
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={busy}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40"
            >
              {refreshing ? "Refreshing…" : "Refresh data"}
            </button>
          </div>
        </div>

        {notice && <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-800">{notice}</p>}
        {places.length === 0 && (
          <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-slate-500">
            Search for a place, use your location, or pick a ground above.
          </p>
        )}
        {loading && (
          <p className="animate-pulse text-slate-500">
            Checking stations… (the first lookup in a new area can take a few seconds)
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-rose-50 p-4 text-rose-800">
            {error}
          </p>
        )}

        {data && !loading && (
          <>
            <p
              className={`rounded-lg px-3 py-2 text-xs ${
                data.dataSource === "mock" ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"
              }`}
            >
              {data.dataSource === "mock" ? "Demo data: readings are simulated." : "Live station data."}
              {data.lastRefreshAt
                ? ` Checked for new readings ${timeAgo((data.generatedAt - data.lastRefreshAt) / 60_000)}.`
                : ""}
            </p>
            {data.unavailable.length > 0 && (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
                No air-quality station within 30 km is reporting PM2.5 for: {data.unavailable.join(", ")}.
                Try a nearby larger town or area.
              </p>
            )}
            <ol className="space-y-3">
              {windows.map((w) => (
                <WindowCard key={`${w.groundId}-${w.start}`} w={w} summary={byId[w.groundId]} now={data.generatedAt} />
              ))}
            </ol>
            {data.windows.length > TOP_N && (
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                className="text-sm font-medium text-sky-700 underline"
              >
                {showAll ? "Show fewer" : `Show all ${data.windows.length} windows`}
              </button>
            )}
          </>
        )}
      </section>

      {data && !loading && data.grounds.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-slate-900">3. Compare places</h2>
          <ComparisonTable grounds={data.grounds} now={data.generatedAt} />
          <p className="text-xs text-slate-500">
            Windows are ranked by a risk-adjusted AQI: estimated AQI plus a penalty that grows as
            confidence drops, so a distant or stale reading cannot win just because it looks cleaner.
            Hourly estimates combine an air-quality model forecast with the latest station reading (or a typical winter daily pattern when the model is unavailable). They are a planning aid, not medical advice.
          </p>
        </section>
      )}
      <footer className="border-t border-slate-200 pt-4 text-xs text-slate-400">
        Station data: OpenAQ. Forecast: Copernicus Atmosphere Monitoring Service (CAMS) via Open-Meteo.com (CC BY 4.0). Place search © OpenStreetMap contributors.
      </footer>
    </main>
  );
}
