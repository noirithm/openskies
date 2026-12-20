"use client";
import { useCallback, useEffect, useState } from "react";
import type { Ground } from "@shared/types";

const KEY = "openskies:favs";

function read(): Ground[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list)
      ? list.filter((g) => g && typeof g.id === "string" && Number.isFinite(g.lat) && Number.isFinite(g.lon))
      : [];
  } catch {
    return [];
  }
}

export function useFavourites() {
  const [favs, setFavs] = useState<Ground[]>([]);

  useEffect(() => {
    setFavs(read());
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY || e.key === null) setFavs(read());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const toggle = useCallback((g: Ground) => {
    setFavs((prev) => {
      const next = prev.some((f) => f.id === g.id)
        ? prev.filter((f) => f.id !== g.id)
        : [...prev, { id: g.id, name: g.name, area: g.area, lat: g.lat, lon: g.lon, sport: g.sport }];
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable: favourite lasts this session only */
      }
      return next;
    });
  }, []);

  const isFav = useCallback((id: string) => favs.some((f) => f.id === id), [favs]);
  return { favs, isFav, toggle };
}
