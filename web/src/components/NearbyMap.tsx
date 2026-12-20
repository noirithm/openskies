"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { verdictFor } from "@shared/aqi";
import { getDirectionsUrl, viewOnMapsUrl } from "@/lib/maps";
import type { GroundSummary } from "@shared/types";
import type { LocationSource } from "./PlaceSearch";

type LeafletNS = typeof import("leaflet");
type Props = {
  center: { lat: number; lon: number; name: string; source: LocationSource };
  grounds: GroundSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

const COLOR = { Go: "#0b9a62", Caution: "#d98a06", "No-go": "#d6342c" } as const;

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

export default function NearbyMap(props: Props) {
  const el = useRef<HTMLDivElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const state = useRef<{ L: LeafletNS; map: import("leaflet").Map; layer: import("leaflet").LayerGroup } | null>(null);
  const fitKey = useRef("");

  const draw = () => {
    const s = state.current;
    if (!s) return;
    const { L, map, layer } = s;
    const { center, grounds, selectedId, onSelect } = propsRef.current;
    layer.clearLayers();

    const centerLabel = center.source === "device" ? "You are here" : `Search location: ${escapeHtml(center.name)}`;
    L.marker([center.lat, center.lon], {
      icon: L.divIcon({ className: "", html: '<div class="you-pulse"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }),
      interactive: true,
      keyboard: false,
    })
      .bindTooltip(centerLabel)
      .addTo(layer);

    const pts: [number, number][] = [[center.lat, center.lon]];
    for (const g of grounds) {
      const verdict = verdictFor(g.nowAqi);
      const color = COLOR[verdict.label];
      const isSel = g.ground.id === selectedId;
      const border = isSel ? "3px solid #fff" : "2px solid rgba(255,255,255,.9)";
      const halo = isSel ? `0 0 0 4px ${color}66, 0 8px 22px rgba(0,0,0,.35)` : "0 2px 8px rgba(0,0,0,.35)";
      const icon = L.divIcon({
        className: "",
        html: `<div style="background:${color};color:#fff;border:${border};border-radius:9999px;min-width:34px;height:34px;display:flex;align-items:center;justify-content:center;font:600 12px system-ui;box-shadow:${halo};transform:scale(${isSel ? 1.18 : 1})">${g.nowAqi}</div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });
      const popupHtml = `
        <div style="font:13px/1.45 system-ui;min-width:190px">
          <div style="font-weight:600;margin-bottom:2px">${escapeHtml(g.ground.name)}</div>
          <div style="margin-bottom:4px">AQI ${g.nowAqi} ·
            <span style="color:${color};font-weight:700">${escapeHtml(verdict.label)}</span>
          </div>
          <div style="margin-bottom:6px;color:#475569">${escapeHtml(verdict.advice)}</div>
          <div style="display:flex;gap:10px">
            <a href="${viewOnMapsUrl(g.ground.lat, g.ground.lon)}" target="_blank" rel="noopener noreferrer" style="color:#0369a1">View on Maps</a>
            <a href="${getDirectionsUrl(g.ground.lat, g.ground.lon)}" target="_blank" rel="noopener noreferrer" style="color:#0369a1">Get Directions</a>
          </div>
        </div>`;
      L.marker([g.ground.lat, g.ground.lon], { icon, title: g.ground.name })
        .bindPopup(popupHtml)
        .on("click", () => onSelect(g.ground.id))
        .addTo(layer);
      pts.push([g.ground.lat, g.ground.lon]);
    }

    // only re-fit the view when the set of grounds or the center changes, not on every selection
    const key = `${center.lat},${center.lon}|${grounds.map((g) => g.ground.id).join(",")}`;
    if (key !== fitKey.current) {
      fitKey.current = key;
      if (pts.length > 1) map.fitBounds(pts, { padding: [30, 30], maxZoom: 15 });
      else map.setView([center.lat, center.lon], 13);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = await import("leaflet");
      if (cancelled || !el.current || state.current) return;
      const map = L.map(el.current).setView([propsRef.current.center.lat, propsRef.current.center.lon], 13);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "© OpenStreetMap contributors",
      }).addTo(map);
      state.current = { L, map, layer: L.layerGroup().addTo(map) };
      draw();
    })();
    return () => {
      cancelled = true;
      const m = state.current?.map;
      if (m) {
        m.stop();
        m.off();
        m.remove();
        // Leaflet schedules a zoom-end callback ~250ms after a zoom animation; cancel it so it never touches a removed map
        (m as unknown as { _animatingZoom: boolean })._animatingZoom = false;
      }
      state.current = null;
      fitKey.current = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    draw();
  });

  return (
    <div
      ref={el}
      data-lenis-prevent
      className="z-0 h-80 w-full overflow-hidden rounded-[1.75rem] border border-line shadow-[var(--shadow)] sm:h-[30rem]"
    />
  );
}
