"use client";

import { useEffect, useState } from "react";
import { searchPlaces } from "@/lib/api";
import type { Ground } from "@shared/types";

export type LocationSource = "device" | "search";

export default function PlaceSearch({
  onAdd,
  disabled,
  autoLocate = false,
}: {
  onAdd: (p: Ground, source: LocationSource) => void;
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
      else if (r.length > 1)
        setMsg(`Found ${r.length} matching places — pick the closest one to be precise.`);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Search failed");
    } finally {
      setBusy(false);
    }
  };

  const pick = (p: Ground) => {
    onAdd(p, "search");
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
        onAdd(
          {
            id: `p_${lat.toFixed(3)}_${lon.toFixed(3)}`,
            name: "My location",
            area: `${lat.toFixed(3)}, ${lon.toFixed(3)}`,
            lat,
            lon,
          },
          "device"
        );
        setResults(null);
        setQ("");
        setMsg(null);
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
    <div className="space-y-3">
      <button type="button" onClick={locate} disabled={disabled || locating} className="btn btn-solid w-full sm:w-auto">
        <svg viewBox="0 0 24 24" className={`h-4 w-4 ${locating ? "animate-spin" : ""}`} fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="3.2" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3" strokeLinecap="round" />
        </svg>
        {locating ? "Detecting your location…" : "Use my location"}
      </button>

      <form onSubmit={search} className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="…or search a city, area or campus (e.g. Thalassery)"
          disabled={disabled}
          maxLength={80}
          className="min-w-0 flex-1 rounded-full border border-line bg-glass-strong px-5 py-3 text-sm text-ink outline-none backdrop-blur-xl transition-[border-color,box-shadow] duration-300 placeholder:text-mute focus:border-accent focus:shadow-[0_0_0_4px_color-mix(in_srgb,var(--accent)_22%,transparent)] disabled:opacity-50"
        />
        <button type="submit" disabled={disabled || busy} className="btn btn-ghost">
          {busy ? "Searching…" : "Search"}
        </button>
      </form>

      {msg && <p className="animate-rise text-sm text-caution">{msg}</p>}

      {results && results.length > 0 && (
        <ul className="glass animate-rise divide-y divide-[var(--line)] overflow-hidden rounded-[1.5rem]">
          {results.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => pick(p)}
                className="w-full px-5 py-3 text-left transition-[background-color,padding] duration-500 ease-expo hover:bg-glass-strong hover:pl-7"
              >
                <span className="block text-sm font-semibold text-ink">{p.name}</span>
                <span className="block truncate text-xs text-mute">{p.area}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
