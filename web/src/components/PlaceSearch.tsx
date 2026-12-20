"use client";

import { useEffect, useState } from "react";
import { searchPlaces } from "@/lib/api";
import type { Ground } from "@shared/types";

export default function PlaceSearch({
  onAdd,
  disabled,
  autoLocate = false,
}: {
  onAdd: (p: Ground) => void;
  disabled: boolean;
  autoLocate?: boolean;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Ground[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (q.trim().length < 3) {
      setMsg("Type at least 3 characters.");
      return;
    }
    setBusy(true);
    setMsg(null);
    setResults(null);
    try {
      const r = await searchPlaces(q);
      setResults(r);
      if (r.length === 0) setMsg("No places found in India. Try a nearby landmark or area name.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Search failed");
    } finally {
      setBusy(false);
    }
  };

  const pick = (p: Ground) => {
    onAdd(p);
    setResults(null);
    setQ("");
    setMsg(null);
  };

  const locate = () => {
    if (!navigator.geolocation) {
      setMsg("Your browser doesn't support location. Search for your area instead.");
      return;
    }
    setLocating(true);
    setMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lon } = pos.coords;
        setLocating(false);
        pick({
          id: `p_${lat.toFixed(3)}_${lon.toFixed(3)}`,
          name: "My location",
          area: `${lat.toFixed(3)}, ${lon.toFixed(3)}`,
          lat,
          lon,
        });
      },
      (err) => {
        setLocating(false);
        setMsg(
          err.code === err.PERMISSION_DENIED
            ? "Location is blocked. Search for your city or area below, or allow location for this site."
            : "Couldn't get your location. Search for your area instead."
        );
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 }
    );
  };

  // First visit: ask for the location straight away so grounds appear without any typing.
  useEffect(() => {
    if (autoLocate) locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={locate}
        disabled={disabled || locating}
        className="w-full rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto"
      >
        {locating ? "Detecting your location…" : "Use my location"}
      </button>

      <form onSubmit={search} className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="…or search a city, area or campus (e.g. Thalassery)"
          disabled={disabled}
          maxLength={80}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={disabled || busy}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 disabled:opacity-40"
        >
          {busy ? "Searching…" : "Search"}
        </button>
      </form>

      {msg && <p className="text-sm text-amber-700">{msg}</p>}

      {results && results.length > 0 && (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
          {results.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => pick(p)} className="w-full px-3 py-2 text-left hover:bg-sky-50">
                <span className="block text-sm font-medium text-slate-900">{p.name}</span>
                <span className="block truncate text-xs text-slate-500">{p.area}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
