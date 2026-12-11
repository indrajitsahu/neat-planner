import { cn } from "@/lib/utils";
import { sanitizeUrl } from "@/lib/security";

// Illustrated preset covers: sky gradient, a sun and layered ridges. Artwork colours are fixed on purpose.
type Scene = { sky: [string, string]; sun: string; ridges: string[]; water?: string; label: string };

export const COVERS: Record<string, Scene> = {
  alps: { label: "Alps", sky: ["#fcd9bd", "#f7a072"], sun: "#fff1e0", ridges: ["#f4b183", "#e07a4f", "#b4533a", "#2f4858"] },
  lake: { label: "Lake", sky: ["#bde4f4", "#f9d5c2"], sun: "#fff7ed", ridges: ["#9cc5d9", "#5f9fb8", "#2f6f86"], water: "#4c9bb5" },
  sunset: { label: "Sunset", sky: ["#ffb199", "#7b5ea7"], sun: "#ffd166", ridges: ["#6d4c8d", "#4a3570", "#2a1f4a"], water: "#5b4785" },
  forest: { label: "Forest", sky: ["#d9f0d3", "#a7d7a0"], sun: "#fffbe6", ridges: ["#7fbf7f", "#4f9a5a", "#2e6b3f", "#1b4332"] },
  sakura: { label: "Sakura", sky: ["#ffe4ef", "#ffc2d9"], sun: "#fff", ridges: ["#f9a8c9", "#e879a6", "#9d4b73"] },
  beach: { label: "Beach", sky: ["#a5e4ff", "#e0f7ff"], sun: "#fff3b0", ridges: ["#7dd3c0"], water: "#38bdf8" },
  city: { label: "City", sky: ["#c7d2fe", "#fbcfe8"], sun: "#fef9c3", ridges: ["#818cf8", "#4f46e5", "#312e81"] },
  desert: { label: "Desert", sky: ["#fde68a", "#fdba74"], sun: "#fff7ed", ridges: ["#f59e0b", "#d97706", "#92400e"] },
};

const RIDGES = [
  "M0 120 L40 70 L70 95 L110 45 L150 90 L190 60 L240 100 L240 160 L0 160Z",
  "M0 130 L30 105 L75 120 L120 80 L165 115 L205 95 L240 118 L240 160 L0 160Z",
  "M0 140 L50 118 L95 135 L140 112 L190 132 L240 120 L240 160 L0 160Z",
  "M0 150 L60 138 L120 148 L180 136 L240 146 L240 160 L0 160Z",
];

export function Cover({ value, className }: { value?: string; className?: string }) {
  if (value && /^(data:|https?:)/.test(value))
    return <img src={sanitizeUrl(value) || undefined} alt="" className={cn("size-full object-cover", className)} draggable={false} />;
  const s = COVERS[value ?? ""] ?? COVERS.alps;
  const id = `cv-${value ?? "alps"}`;
  const ridges = s.ridges.length === 1 ? [s.ridges[0]] : s.ridges;
  return (
    <svg viewBox="0 0 240 160" preserveAspectRatio="xMidYMid slice" className={cn("size-full", className)} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={s.sky[0]} />
          <stop offset="1" stopColor={s.sky[1]} />
        </linearGradient>
      </defs>
      <rect width="240" height="160" fill={`url(#${id})`} />
      <circle cx="176" cy="48" r="20" fill={s.sun} opacity="0.9" />
      <path d="M58 36 q4 -4 8 0 q4 -4 8 0" stroke="#fff" strokeOpacity="0.7" fill="none" strokeWidth="1.5" />
      {ridges.map((c, i) => (
        <path key={i} d={RIDGES[(i + (4 - ridges.length)) % 4]} fill={c} opacity={s.water && i === ridges.length - 1 ? 0.95 : 1} />
      ))}
      {s.water && <rect y="138" width="240" height="22" fill={s.water} opacity="0.85" />}
      {s.water && <path d="M20 146 h30 M90 152 h40 M170 147 h28" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.5" />}
    </svg>
  );
}
