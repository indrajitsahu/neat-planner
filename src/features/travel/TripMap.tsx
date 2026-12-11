"use client";

// Loaded only in the browser (next/dynamic with ssr: false): Leaflet touches window on import
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect } from "react";
import { MapContainer, Marker, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";

export type Pin = { id: string; lat: number; lng: number; label: string; main?: boolean };

// Pin drawn with CSS so no marker image assets are needed
const pinIcon = (main?: boolean) =>
  L.divIcon({
    className: "",
    iconSize: [30, 30],
    iconAnchor: [15, 28],
    html: `<span style="display:grid;place-items:center;width:30px;height:30px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${
      main ? "var(--accent)" : "var(--inverse)"
    };box-shadow:0 4px 12px rgba(0,0,0,.25);border:2px solid #fff"><span style="width:9px;height:9px;border-radius:50%;background:#fff"></span></span>`,
  });

function Fly({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo(center, zoom, { duration: 0.8 });
  }, [map, center[0], center[1], zoom]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

// The container changes size (mini card -> fullscreen); Leaflet needs telling
function Resize() {
  const map = useMap();
  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
  return null;
}

function ClickToDrop({ onDrop }: { onDrop?: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onDrop?.(e.latlng.lat, e.latlng.lng) });
  return null;
}

export default function TripMap({
  center,
  zoom = 11,
  pins,
  interactive = true,
  onDrop,
}: {
  center: [number, number];
  zoom?: number;
  pins: Pin[];
  interactive?: boolean;
  onDrop?: (lat: number, lng: number) => void;
}) {
  return (
    <MapContainer
      center={center}
      zoom={zoom}
      zoomControl={interactive}
      dragging={interactive}
      scrollWheelZoom={interactive}
      doubleClickZoom={interactive}
      touchZoom={interactive}
      attributionControl={interactive}
      className="size-full"
      style={{ background: "var(--track)" }}
    >
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />
      {pins.map((p) => (
        <Marker key={p.id} position={[p.lat, p.lng]} icon={pinIcon(p.main)}>
          {interactive && <Tooltip direction="top" offset={[0, -26]}>{p.label}</Tooltip>}
        </Marker>
      ))}
      <Fly center={center} zoom={zoom} />
      <Resize />
      {interactive && <ClickToDrop onDrop={onDrop} />}
    </MapContainer>
  );
}
