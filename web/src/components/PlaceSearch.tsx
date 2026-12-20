"use client";

import { useState } from "react";
import { searchPlaces } from "@/lib/api";
import type { Ground } from "@shared/types";

export default function PlaceSearch({ onAdd, disabled }: { onAdd: (p: Ground) => void; disabled: boolean }) {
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
      setMsg("Your browser doesn't support location.");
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
            ? "Location permission was denied. You can search for a place instead."
            : "Couldn't get your location. Try searching instead."
        );
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 }
    );
  };

  return (
    <div className="space-y-2">
      <form onSubmit={search} className="flex flex-col gap-2 sm:flex-row">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search a ground, campus or area (e.g. Wankhede Stadium)"
          disabled={disabled}
          maxLength={80}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-50"
        />
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={disabled || busy}
            className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
          >
            {busy ? "Searching…" : "Search"}
          </button>
          <button
            type="button"
            onClick={locate}
            disabled={disabled || locating}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 disabled:opacity-40"
          >
            {locating ? "Locating…" : "Use my location"}
          </button>
        </div>
      </form>

      {msg && <p className="text-sm text-amber-700">{msg}</p>}

      {results && results.length > 0 && (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
          {results.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => pick(p)}
                className="w-full px-3 py-2 text-left hover:bg-sky-50"
              >
                <span className="block text-sm font-medium text-slate-900">{p.name}</span>
                <span className="block truncate text-xs text-slate-500">{p.area}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-slate-400">Place search © OpenStreetMap contributors</p>
    </div>
  );
}
