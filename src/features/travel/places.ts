export type Place = { name: string; lat: number; lng: number };

// OpenStreetMap Nominatim; called only on explicit search, never per keystroke
export async function searchPlaces(q: string): Promise<Place[]> {
  const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=6&q=${encodeURIComponent(q)}`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) return [];
  const rows = (await res.json()) as { display_name: string; lat: string; lon: string }[];
  return rows.map((r) => ({ name: r.display_name, lat: Number(r.lat), lng: Number(r.lon) }));
}
