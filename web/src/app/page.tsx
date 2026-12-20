"use client";

import { useCallback, useEffect, useState } from "react";
import ComparisonTable from "@/components/ComparisonTable";
import GroundCard from "@/components/GroundCard";
import NearbyMap from "@/components/NearbyMap";
import PlaceSearch, { type LocationSource } from "@/components/PlaceSearch";
import ThemeToggle from "@/components/ThemeToggle";
import Reveal from "@/components/Reveal";
import SkyBackdrop, { type SkyMood } from "@/components/SkyBackdrop";
import { verdictFor } from "@shared/aqi";
import { fetchNearby, fetchRanking, refreshData, type Sport } from "@/lib/api";
import { clock, timeAgo } from "@/lib/format";
import { useFavourites } from "@/lib/favourites";
import { ageData, cacheKey, loadCache, saveCache } from "@/lib/offlineCache";
import { useOnline } from "@/lib/useOnline";
import PwaClient from "@/components/PwaClient";
import type { Ground, RankingResponse } from "@shared/types";

type Center = { lat: number; lon: number; name: string; source: LocationSource };

const SPORTS: { id: Sport; label: string }[] = [
  { id: "cricket", label: "Cricket" },
  { id: "football", label: "Football" },
  { id: "running", label: "Running track" },
  { id: "any", label: "Any sports ground" },
];
const RADII = [2, 5, 10, 20];
const STORAGE_KEY = "openskies:center";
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
  const [view, setView] = useState<"nearby" | "saved">("nearby");
  const [staleAt, setStaleAt] = useState<number | null>(null);
  const { favs, isFav, toggle } = useFavourites();
  const online = useOnline();

  // restore the last location (a per-device convenience)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const c = JSON.parse(raw) as Center;
      if (Number.isFinite(c.lat) && Number.isFinite(c.lon)) {
        // locations saved before "source" existed were always a search pick
        setCenter({ ...c, source: c.source === "device" ? "device" : "search" });
      }
    } catch {
      /* storage unavailable: fine */
    }
  }, []);

  const pickCenter = useCallback((p: Ground, source: LocationSource) => {
    const c: Center = { lat: p.lat, lon: p.lon, name: p.name, source };
    setCenter(c);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(c));
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!center || view !== "nearby") return;
    let cancelled = false;
    const key = cacheKey(center, sport, radiusKm);
    (async () => {
      setError(null);
      setEmpty(false);
      setNotice(null);
      setStaleAt(null);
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
        setStaleAt(null);
        saveCache(key, r);
        setSelectedId(r.grounds[0]?.ground.id ?? null);
      } catch (e) {
        if (cancelled) return;
        const hit = loadCache(key);
        if (hit) {
          const aged = ageData(hit.data);
          setData(aged);
          setStaleAt(hit.savedAt);
          setSelectedId(aged.grounds[0]?.ground.id ?? null);
        } else {
          setError(e instanceof Error ? e.message : "Something went wrong");
        }
      } finally {
        if (!cancelled) setPhase("idle");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [center, sport, radiusKm, tick, view]);

  // Saved grounds view: rank just the favourites (falls back to the saved snapshot offline)
  useEffect(() => {
    if (view !== "saved") return;
    if (favs.length === 0) {
      setData(null);
      setStaleAt(null);
      return;
    }
    let cancelled = false;
    (async () => {
      setError(null);
      setEmpty(false);
      setNotice(null);
      setStaleAt(null);
      setPhase("air");
      try {
        const r = await fetchRanking(favs.slice(0, MAX_RANKED));
        if (cancelled) return;
        setData(r);
        saveCache("saved", r);
        setSelectedId(r.grounds[0]?.ground.id ?? null);
      } catch (e) {
        if (cancelled) return;
        const hit = loadCache("saved");
        if (hit) {
          const aged = ageData(hit.data);
          setData(aged);
          setStaleAt(hit.savedAt);
          setSelectedId(aged.grounds[0]?.ground.id ?? null);
        } else {
          setError(e instanceof Error ? e.message : "Something went wrong");
        }
      } finally {
        if (!cancelled) setPhase("idle");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [view, favs, tick]);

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

  // Presentation only: the sky dulls as the selected ground's air gets worse.
  const selectedGround = data?.grounds.find((g) => g.ground.id === selectedId) ?? data?.grounds[0];
  const verdictLabel = selectedGround && !loading ? verdictFor(selectedGround.nowAqi).label : "Go";
  const mood: SkyMood = verdictLabel === "No-go" ? "smog" : verdictLabel === "Caution" ? "haze" : "clear";

  return (
    <>
      <SkyBackdrop mood={mood} />
      <main className="relative mx-auto max-w-6xl px-5 pb-20 sm:px-8">
        <header className="flex items-center justify-between pt-6 sm:pt-8">
          <div className="flex items-center gap-2.5" aria-hidden="true">
            <svg viewBox="0 0 32 32" className="h-7 w-7">
              <circle cx="16" cy="16" r="15" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <path d="M1 20c5-4 9-4 15 0s10 4 15 0" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <circle cx="22" cy="10" r="3.2" fill="currentColor" />
            </svg>
          </div>
          <div className="flex items-center gap-2">
            <PwaClient />
            <ThemeToggle />
          </div>
        </header>

        <section className="pb-10 pt-12 sm:pb-14 sm:pt-20 lg:pt-28">
          <h1 className="display text-[clamp(5.2rem,24vw,18rem)] text-ink">
            <span className="mask">
              <span style={{ animationDelay: "120ms" }}>Open</span>
            </span>
            <span className="mask">
              <span style={{ animationDelay: "260ms" }}>Skies</span>
            </span>
          </h1>
          <p
            className="mt-8 max-w-md animate-rise text-base leading-relaxed text-soft sm:mt-10 sm:text-lg lg:ml-auto lg:-mt-10"
            style={{ animationDelay: "700ms" }}
          >
            Find sports grounds near you and see whether the air is good to play in, now and over the next 24 hours.
          </p>
        </section>

        <Reveal>
          <section className="glass rounded-[2rem] p-5 sm:p-8 lg:p-10">
            <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
              <div className="space-y-4">
                <h2 className="display-tight text-3xl font-medium text-ink sm:text-4xl">Where are you?</h2>
                <PlaceSearch onAdd={pickCenter} disabled={false} />
                {center && (
                  <p className="animate-fadeIn text-sm text-soft">
                    {center.source === "device" ? (
                      <>
                        Showing grounds near <span className="font-semibold text-ink">your current location</span>
                      </>
                    ) : (
                      <>
                        Showing grounds near your selected search location:{" "}
                        <span className="font-semibold text-ink">{center.name}</span>
                      </>
                    )}
                  </p>
                )}
              </div>

              <div className="space-y-6 lg:border-l lg:border-line lg:pl-12">
                <div className="space-y-3">
                  <p className="text-sm font-medium text-mute">Sport</p>
                  <div className="flex flex-wrap gap-2">
                    {SPORTS.map((s) => (
                      <button key={s.id} type="button" onClick={() => setSport(s.id)} data-on={sport === s.id} className="chip">
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-3">
                  <p className="text-sm font-medium text-mute">Within</p>
                  <div className="flex flex-wrap gap-2">
                    {RADII.map((r) => (
                      <button key={r} type="button" onClick={() => setRadiusKm(r)} data-on={radiusKm === r} className="chip">
                        {r} km
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </Reveal>

        <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="View">
          <button type="button" className="chip" data-on={view === "nearby"} aria-pressed={view === "nearby"} onClick={() => setView("nearby")}>
            Nearby grounds
          </button>
          <button type="button" className="chip" data-on={view === "saved"} aria-pressed={view === "saved"} onClick={() => setView("saved")}>
            ★ Saved ({favs.length})
          </button>
        </div>

        {!center && view === "nearby" && (
          <Reveal delay={120} className="mt-10">
            <p className="mx-auto max-w-lg rounded-[1.75rem] border border-dashed border-line p-8 text-center text-soft">
              Tap <span className="font-semibold text-ink">Use my location</span>, or search for your city or area, to find
              grounds near you.
            </p>
          </Reveal>
        )}

        <div className="space-y-3 pt-8" aria-live="polite">
          {loading && (
            <div className="animate-fadeIn space-y-3">
              <p className="shimmer-text text-lg font-medium">
                {phase === "grounds"
                  ? "Finding grounds on the map… (the first lookup in a new area can take a few seconds)"
                  : "Checking air quality…"}
              </p>
              <div className="h-px w-full overflow-hidden bg-line">
                <div className="h-full w-1/3 animate-[drift_1.6s_ease-in-out_infinite_alternate] bg-accent" />
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="animate-rise rounded-2xl border border-nogo/40 bg-glass-strong p-4 text-nogo backdrop-blur-xl">
              {error}
            </p>
          )}
          {notice && (
            <p className="animate-rise rounded-2xl border border-line bg-glass-strong px-4 py-3 text-sm text-accent backdrop-blur-xl">
              {notice}
            </p>
          )}
        </div>

        {empty && !loading && center && (
          <Reveal className="mt-6">
            <div className="glass space-y-4 rounded-[2rem] p-6 sm:p-8">
              <p className="display-tight text-2xl font-medium text-ink sm:text-3xl">
                No {sport === "any" ? "sports grounds" : `${sport} grounds`} are mapped within {radiusKm} km in
                OpenStreetMap.
              </p>
              <p className="text-sm text-soft">
                Try &quot;Any sports ground&quot; or a larger radius, or check the air right where you are.
              </p>
              <button type="button" onClick={checkHere} className="btn btn-solid">
                Check air quality at this spot
              </button>
            </div>
          </Reveal>
        )}

        {view === "saved" && favs.length === 0 && (
          <Reveal className="mt-6">
            <p className="mx-auto max-w-lg rounded-[1.75rem] border border-dashed border-line p-8 text-center text-soft">
              No saved grounds yet. Tap <span className="font-semibold text-ink">Save</span> on any ground to keep it here.
            </p>
          </Reveal>
        )}

        {data && !loading && (center || view === "saved") && (
          <section className="mt-10 space-y-8 sm:mt-14">
            {staleAt && (
              <p role="status" className="animate-rise rounded-2xl border border-caution/50 bg-glass-strong px-4 py-3 text-sm text-ink backdrop-blur-xl">
                <span className="font-semibold text-caution">{online ? "Couldn’t reach the server." : "You’re offline."}</span>{" "}
                Showing saved readings from {timeAgo((Date.now() - staleAt) / 60_000)} ({clock(staleAt)}). The ages below
                already include that time. Reconnect and tap Refresh data for current air quality.
              </p>
            )}
            <Reveal>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p
                  className={`inline-flex items-center gap-2.5 rounded-full border border-line bg-glass px-4 py-2 text-xs font-medium backdrop-blur-xl ${
                    data.dataSource === "mock" || staleAt ? "text-caution" : "text-go"
                  }`}
                >
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-60" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-current" />
                  </span>
                  <span>
                    {staleAt ? "Saved readings." : data.dataSource === "mock" ? "Demo data." : "Live station data."}
                    {data.lastRefreshAt
                      ? ` Checked for new readings ${timeAgo((data.generatedAt - data.lastRefreshAt) / 60_000)}.`
                      : ""}
                  </span>
                </p>
                <button type="button" onClick={onRefresh} disabled={refreshing || !online} className="btn btn-ghost">
                  {refreshing ? "Refreshing…" : "Refresh data"}
                </button>
              </div>
            </Reveal>

            {center && view === "nearby" && data.grounds.length > 0 && (
              <Reveal delay={80}>
                <NearbyMap center={center} grounds={data.grounds} selectedId={selectedId} onSelect={select} />
              </Reveal>
            )}

            {data.unavailable.length > 0 && (
              <p className="rounded-2xl border border-nogo/40 bg-glass-strong px-4 py-3 text-sm text-nogo backdrop-blur-xl">
                No air-quality data at all for: {data.unavailable.join(", ")}.
              </p>
            )}

            <ol className="ranking">
              {data.grounds.map((g) => (
                <GroundCard
                  key={g.ground.id}
                  g={g}
                  now={data.generatedAt}
                  selected={g.ground.id === selectedId}
                  onSelect={() => setSelectedId(g.ground.id)}
                  isFav={isFav(g.ground.id)}
                  onToggleFav={() => toggle(g.ground)}
                />
              ))}
            </ol>

            <Reveal>
              <details className="glass group rounded-[1.75rem] p-4 sm:p-5">
                <summary className="flex cursor-pointer items-center justify-between gap-3 text-sm font-semibold text-ink">
                  Compare all in a table
                  <svg className="chev h-4 w-4 text-mute" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="m5 8 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </summary>
                <div className="details-body mt-4">
                  <ComparisonTable grounds={data.grounds} now={data.generatedAt} />
                </div>
              </details>
            </Reveal>

            <Reveal>
              <p className="max-w-2xl text-xs leading-relaxed text-mute">
                Grounds are sorted best-first for right now, with a penalty for low-confidence readings so a distant
                or stale station cannot win by looking clean. Estimates combine a model forecast with the latest
                station reading and are a planning aid, not medical advice.
              </p>
            </Reveal>
          </section>
        )}

        <footer className="mt-16 border-t border-line pt-5 text-xs leading-relaxed text-mute">
          Grounds and place search: © OpenStreetMap contributors. Station data: OpenAQ. Forecast: Copernicus
          Atmosphere Monitoring Service (CAMS) via Open-Meteo.com (CC BY 4.0).
        </footer>
      </main>
    </>
  );
}
