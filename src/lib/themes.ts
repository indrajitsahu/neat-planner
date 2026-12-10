import type { Theme } from "./types";

// Colour themes override the base CSS variables in globals.css. "Warm Stone" is the
// original look and follows the Light/Dark toggle; the others carry their own mode.
export interface Palette {
  id: string;
  name: string;
  mode?: Theme;
  bg: string;
  surface: string;
  blobs: [string, string, string];
  ink: string;
  soft: string;
  faint: string;
  accent: string;
}

export const DEFAULT_PALETTE = "warm-stone";

export const PALETTES: Palette[] = [
  { id: "warm-stone", name: "Warm Stone", bg: "#e9e5df", surface: "#ffffff", blobs: ["#f3dccb", "#dfe6da", "#e9d9df"], ink: "#1f1d1b", soft: "#6b6560", faint: "#a39e97", accent: "#d9824b" },
  { id: "obsidian", name: "Obsidian", mode: "dark", bg: "#0d0e10", surface: "#1a1c20", blobs: ["#1d1a2b", "#14201f", "#241a1a"], ink: "#e8e8ea", soft: "#9a9ca3", faint: "#5d6068", accent: "#8b7cf6" },
  { id: "nord", name: "Nord", mode: "dark", bg: "#2e3440", surface: "#3b4252", blobs: ["#3b4a5e", "#34474a", "#433f55"], ink: "#eceff4", soft: "#b6bdca", faint: "#7b869a", accent: "#88c0d0" },
  { id: "catppuccin", name: "Catppuccin", mode: "dark", bg: "#1e1e2e", surface: "#313244", blobs: ["#3a2d4a", "#263a3b", "#45303a"], ink: "#cdd6f4", soft: "#a6adc8", faint: "#6c7086", accent: "#cba6f7" },
  { id: "dracula", name: "Dracula", mode: "dark", bg: "#282a36", surface: "#343746", blobs: ["#3d2f52", "#2a3f3a", "#4a2c3e"], ink: "#f8f8f2", soft: "#bfc0d0", faint: "#6f7391", accent: "#ff79c6" },
  { id: "rose-pine", name: "Rose Pine", mode: "dark", bg: "#191724", surface: "#26233a", blobs: ["#3a2638", "#1f3036", "#2f2440"], ink: "#e0def4", soft: "#908caa", faint: "#6e6a86", accent: "#ebbcba" },
  { id: "forest", name: "Forest", mode: "dark", bg: "#1b2420", surface: "#26332c", blobs: ["#2a3a2a", "#1f3330", "#3a3a25"], ink: "#e3ecdf", soft: "#a8b8a2", faint: "#6c7d68", accent: "#8fc27a" },
  { id: "espresso", name: "Espresso", mode: "dark", bg: "#211a16", surface: "#31261f", blobs: ["#3d2a1f", "#2e2a1e", "#3a231f"], ink: "#f0e6dc", soft: "#bba999", faint: "#7d6c5f", accent: "#d49a6a" },
  { id: "solarized-dark", name: "Solarized Dark", mode: "dark", bg: "#002b36", surface: "#073642", blobs: ["#0b3d4a", "#12403a", "#2a3a1f"], ink: "#eee8d5", soft: "#93a1a1", faint: "#586e75", accent: "#b58900" },
  { id: "oceanic", name: "Oceanic", mode: "dark", bg: "#0f1c2b", surface: "#1a2b3f", blobs: ["#183654", "#12333a", "#1f2a4a"], ink: "#e2ecf7", soft: "#9db2c8", faint: "#5f7690", accent: "#4fb3d9" },
  { id: "sakura", name: "Sakura", mode: "light", bg: "#fbeff2", surface: "#ffffff", blobs: ["#f9d3dc", "#f3e3ea", "#e8dcf4"], ink: "#3a2a30", soft: "#8a6f78", faint: "#bca6ae", accent: "#e0789a" },
  { id: "monochrome", name: "Monochrome", mode: "light", bg: "#efefef", surface: "#ffffff", blobs: ["#e2e2e2", "#f6f6f6", "#dadada"], ink: "#111111", soft: "#5c5c5c", faint: "#9e9e9e", accent: "#111111" },
];

export const paletteById = (id: string) => PALETTES.find((p) => p.id === id) ?? PALETTES[0];

const VARS = ["--bg", "--blob-1", "--blob-2", "--blob-3", "--ink", "--ink-soft", "--ink-faint", "--accent", "--inverse", "--on-inverse", "--glass", "--glass-strong"];

export const paletteVars = (p: Palette): Record<string, string> => ({
  "--bg": p.bg,
  "--blob-1": p.blobs[0],
  "--blob-2": p.blobs[1],
  "--blob-3": p.blobs[2],
  "--ink": p.ink,
  "--ink-soft": p.soft,
  "--ink-faint": p.faint,
  "--accent": p.accent,
  "--inverse": p.ink,
  "--on-inverse": p.bg,
  "--glass": `color-mix(in srgb, ${p.surface} 55%, transparent)`,
  "--glass-strong": `color-mix(in srgb, ${p.surface} 82%, transparent)`,
});

// Applies a palette to <html>. The default palette clears overrides and uses the light/dark toggle.
export function applyPalette(id: string, theme: Theme) {
  const root = document.documentElement;
  const p = paletteById(id);
  for (const v of VARS) root.style.removeProperty(v);
  if (p.id !== DEFAULT_PALETTE) for (const [k, v] of Object.entries(paletteVars(p))) root.style.setProperty(k, v);
  root.classList.toggle("dark", (p.mode ?? theme) === "dark");
}

// Inline script for <head>: same as applyPalette, run before first paint to avoid a flash.
export const paletteBootScript = (storageKey: string) =>
  `try{var s=(JSON.parse(localStorage.getItem(${JSON.stringify(storageKey)})||"{}").state||{}).settings||{};` +
  `var P=${JSON.stringify(Object.fromEntries(PALETTES.filter((p) => p.id !== DEFAULT_PALETTE).map((p) => [p.id, { m: p.mode, v: paletteVars(p) }])))};` +
  `var p=P[s.palette],r=document.documentElement;if(p){for(var k in p.v)r.style.setProperty(k,p.v[k]);}` +
  `if((p?p.m:s.theme)==="dark")r.classList.add("dark")}catch(e){}`;
