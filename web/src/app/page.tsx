"use client";

import { useEffect, useState } from "react";
import ComparisonTable from "@/components/ComparisonTable";
import GroundPicker from "@/components/GroundPicker";
import WindowCard from "@/components/WindowCard";
import { fetchRanking } from "@/lib/api";
import { GROUNDS } from "@shared/data/grounds";
import type { RankingResponse } from "@shared/types";

const MAX_GROUNDS = 4;
const TOP_N = 6;

export default function Home() {
  const [selected, setSelected] = useState<string[]>(["kotla", "du-north", "jln"]);
  const [data, setData] = useState<RankingResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (selected.length === 0) {
      setData(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchRanking(selected)
      .then((r) => !cancelled && setData(r))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Something went wrong"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [selected, tick]);

  const toggle = (id: string) =>
    setSelected((s) =>
      s.includes(id) ? s.filter((x) => x !== id) : s.length >= MAX_GROUNDS ? s : [...s, id]
    );

  const byId = Object.fromEntries((data?.grounds ?? []).map((g) => [g.ground.id, g]));
  const windows = data ? (showAll ? data.windows : data.windows.slice(0, TOP_N)) : [];

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-8">
      <header>
        <h1 className="text-3xl font-bold text-slate-900">Clear Air Window</h1>
        <p className="mt-1 text-slate-600">
          Find the least-polluted practice slot in the next 24 hours, and see how much to trust each
          reading.
        </p>
      </header>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-semibold text-slate-900">1. Choose grounds</h2>
          <span className="text-sm text-slate-500">
            {selected.length}/{MAX_GROUNDS} selected
          </span>
        </div>
        <GroundPicker grounds={GROUNDS} selected={selected} max={MAX_GROUNDS} onToggle={toggle} />
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">2. Best practice windows</h2>
          <button
            type="button"
            onClick={() => setTick((t) => t + 1)}
            disabled={loading || selected.length === 0}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-40"
          >
            Recalculate
          </button>
        </div>

        {selected.length === 0 && (
          <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-slate-500">
            Select at least one ground to see recommendations.
          </p>
        )}
        {loading && <p className="animate-pulse text-slate-500">Checking stations…</p>}
        {error && (
          <p role="alert" className="rounded-xl bg-rose-50 p-4 text-rose-800">
            {error}
          </p>
        )}

        {data && !loading && (
          <>
            {data.dataSource === "mock" && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Demo mode: readings are mock data.
              </p>
            )}
            {data.unavailable.length > 0 && (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">
                No usable station data for: {data.unavailable.join(", ")}.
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
          <h2 className="text-lg font-semibold text-slate-900">3. Compare grounds</h2>
          <ComparisonTable grounds={data.grounds} now={data.generatedAt} />
          <p className="text-xs text-slate-500">
            Windows are ranked by a risk-adjusted AQI: estimated AQI plus a penalty that grows as
            confidence drops, so a distant or stale reading cannot win just because it looks cleaner.
          </p>
        </section>
      )}
    </main>
  );
}
