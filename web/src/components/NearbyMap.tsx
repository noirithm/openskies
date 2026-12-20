"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { verdictFor } from "@shared/aqi";
import type { GroundSummary } from "@shared/types";

type LeafletNS = typeof import("leaflet");
type Props = {
  center: { lat: number; lon: number };
  grounds: GroundSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

const COLOR = { Go: "#059669", Caution: "#d97706", "No-go": "#dc2626" } as const;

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

    L.circleMarker([center.lat, center.lon], {
      radius: 8,
      color: "#1d4ed8",
      fillColor: "#3b82f6",
      fillOpacity: 1,
      weight: 3,
    })
      .bindTooltip("You are here")
      .addTo(layer);

    const pts: [number, number][] = [[center.lat, center.lon]];
    for (const g of grounds) {
      const color = COLOR[verdictFor(g.nowAqi).label];
      const border = g.ground.id === selectedId ? "3px solid #0f172a" : "2px solid #fff";
      const icon = L.divIcon({
        className: "",
        html: `<div style="background:${color};color:#fff;border:${border};border-radius:9999px;min-width:34px;height:34px;display:flex;align-items:center;justify-content:center;font:600 12px system-ui;box-shadow:0 1px 4px rgba(0,0,0,.4)">${g.nowAqi}</div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });
      L.marker([g.ground.lat, g.ground.lon], { icon, title: g.ground.name })
        .on("click", () => onSelect(g.ground.id))
        .addTo(layer);
      pts.push([g.ground.lat, g.ground.lon]);
    }

    // only re-fit the view when the set of grounds changes, not on every selection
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
      state.current?.map.remove();
      state.current = null;
      fitKey.current = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    draw();
  });

  return <div ref={el} className="z-0 h-72 w-full overflow-hidden rounded-xl border border-slate-200 sm:h-96" />;
}
