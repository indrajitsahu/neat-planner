"use client";

import { useMemo, useRef, useState } from "react";
import { Download, Palette as PaletteIcon, Search, Upload } from "lucide-react";
import { STORAGE_KEY, usePlanner } from "@/store";
import { PALETTES, applyPalette, paletteById, type Palette } from "@/lib/themes";
import { SOCIAL_LABELS, site } from "@/config/site";
import { cn } from "@/lib/utils";
import { Modal } from "@/components/ui";

type Legal = "Privacy" | "Security" | "Terms";

export function Footer() {
  const [legal, setLegal] = useState<Legal | null>(null);
  const [themesOpen, setThemesOpen] = useState(false);
  const palette = paletteById(usePlanner((s) => s.settings.palette));
  const links = Object.entries(site.links).filter(([, url]) => url) as [keyof typeof site.links, string][];

  return (
    <footer className="mx-auto max-w-[1240px] px-3 pb-28 sm:px-6 lg:pb-8">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-5 text-xs text-ink-soft">
        {links.map(([key, url]) => (
          <a
            key={key}
            href={url}
            target={url.startsWith("mailto:") ? undefined : "_blank"}
            rel="noopener noreferrer"
            className="transition hover:text-ink"
          >
            {SOCIAL_LABELS[key]}
          </a>
        ))}
        <span className="hidden h-3 w-px bg-line sm:block" />
        {(["Privacy", "Security", "Terms"] as const).map((l) => (
          <button key={l} type="button" onClick={() => setLegal(l)} className="transition hover:text-ink">
            {l}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setThemesOpen(true)}
          className="glass-strong ml-auto flex h-8 items-center gap-2 rounded-full px-3 font-medium text-ink"
        >
          <PaletteIcon size={13} />
          {palette.name}
          <Dots p={palette} />
        </button>
      </div>
      <p className="mt-3 text-[11px] text-ink-faint">
        {site.name} - your data stays in this browser.
      </p>

      <Modal open={legal !== null} onClose={() => setLegal(null)} title={legal ?? ""} width="max-w-lg">
        {legal && <LegalCopy kind={legal} />}
      </Modal>
      <ThemePicker open={themesOpen} onClose={() => setThemesOpen(false)} />
    </footer>
  );
}

function Dots({ p }: { p: Palette }) {
  return (
    <span className="flex items-center gap-0.5 rounded-full p-0.5" style={{ background: p.bg }}>
      {[p.ink, p.accent, p.soft].map((c, i) => (
        <span key={i} className="size-2.5 rounded-full" style={{ background: c }} />
      ))}
    </span>
  );
}

function ThemePicker({ open, onClose }: { open: boolean; onClose: () => void }) {
  const saved = usePlanner((s) => s.settings.palette);
  const theme = usePlanner((s) => s.settings.theme);
  const setPalette = usePlanner((s) => s.setPalette);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const list = useMemo(() => PALETTES.filter((p) => p.name.toLowerCase().includes(query.toLowerCase().trim())), [query]);

  // Hover previews by applying the palette directly; closing without choosing restores the saved one
  const preview = (p: Palette) => applyPalette(p.id, p.mode ?? theme);
  // Read the store directly: after a click the saved palette changes before this list unmounts
  const revert = () => {
    const { palette, theme: t } = usePlanner.getState().settings;
    applyPalette(palette, t);
  };
  const close = () => {
    revert();
    setQuery("");
    onClose();
  };
  const choose = (p: Palette) => {
    setPalette(p.id, p.mode ?? theme);
    setQuery("");
    onClose();
  };

  return (
    <Modal open={open} onClose={close} title="Theme" width="max-w-md" overlayClassName="bg-transparent backdrop-blur-none">
      <div className="space-y-3">
        <label className="flex items-center gap-2 rounded-xl border border-line bg-glass px-3">
          <Search size={15} className="text-ink-faint" />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCursor(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const next = (cursor + (e.key === "ArrowDown" ? 1 : -1) + list.length) % Math.max(list.length, 1);
                setCursor(next);
                if (list[next]) preview(list[next]);
              } else if (e.key === "Enter" && list[cursor]) choose(list[cursor]);
            }}
            placeholder="Search themes..."
            aria-label="Search themes"
            className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-ink-faint"
          />
        </label>
        <ul className="max-h-[55dvh] overflow-y-auto" onMouseLeave={revert} role="listbox" aria-label="Themes">
          {list.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                role="option"
                aria-selected={p.id === saved}
                onMouseEnter={() => {
                  setCursor(i);
                  preview(p);
                }}
                onFocus={() => preview(p)}
                onClick={() => choose(p)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition",
                  i === cursor ? "bg-inverse text-on-inverse" : "hover:bg-track",
                )}
              >
                <span className="flex-1">
                  {p.name}
                  {p.id === saved && <span className="ml-2 text-xs opacity-60">current</span>}
                </span>
                <span className="text-[11px] opacity-60">{p.mode ?? "light / dark"}</span>
                <Dots p={p} />
              </button>
            </li>
          ))}
          {list.length === 0 && <li className="px-3 py-2 text-sm text-ink-faint">No theme matches.</li>}
        </ul>
        <p className="text-xs text-ink-faint">Hover to preview, click to apply. Warm Stone follows the Light / Dark switch.</p>
      </div>
    </Modal>
  );
}

function LegalCopy({ kind }: { kind: Legal }) {
  if (kind === "Privacy")
    return (
      <div className="space-y-3 text-sm leading-relaxed text-ink-soft">
        <p>
          {site.name} has no accounts and no server database. Everything you enter - tasks, money, notes, moods and settings - is saved
          only in this browser&apos;s <code>localStorage</code> on this device.
        </p>
        <p>
          We do not collect analytics, use tracking cookies or sell data. The only network request the app makes is to fetch the public
          USD / INR exchange rate, which contains none of your data.
        </p>
        <p>
          Clearing your browser&apos;s site data, using a private window or switching devices means your data will not be there. Keep a
          backup:
        </p>
        <BackupButtons />
      </div>
    );
  if (kind === "Security")
    return (
      <div className="space-y-3 text-sm leading-relaxed text-ink-soft">
        <p>Your data never leaves your device, so there is no server for anyone to break into. It is as safe as the device and browser you use.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Anyone with access to this browser profile can open the app and read your data. Lock your device.</li>
          <li>Avoid using {site.name} on shared or public computers.</li>
          <li>Backup files are plain JSON. Store them somewhere private.</li>
          <li>Pasted notebook content is converted to plain text so pages cannot carry hidden scripts.</li>
        </ul>
        <p>Found a security issue? Please report it through the Contact link.</p>
      </div>
    );
  return (
    <div className="space-y-3 text-sm leading-relaxed text-ink-soft">
      <p>{site.name} is a free personal planning tool, provided as is, without warranties of any kind.</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>You own your data and are responsible for backing it up.</li>
        <li>Exchange rates are for convenience only and may be delayed or approximate. Do not rely on them for financial decisions.</li>
        <li>Fitness and mood features are for personal tracking, not medical advice.</li>
        <li>Do not use the app for anything unlawful.</li>
      </ul>
      <p>These terms may change as the app grows, for example when optional cloud sync is added.</p>
    </div>
  );
}

function BackupButtons() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState("");

  const download = () => {
    const blob = new Blob([localStorage.getItem(STORAGE_KEY) ?? "{}"], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `neat-planner-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const restore = async (file: File) => {
    try {
      const text = await file.text();
      if (!JSON.parse(text)?.state) throw new Error("not a backup");
      if (!window.confirm("Replace all current data with this backup?")) return;
      localStorage.setItem(STORAGE_KEY, text);
      await usePlanner.persist.rehydrate();
      setStatus("Backup restored.");
    } catch {
      setStatus("That file is not a Neat Planner backup.");
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={download} className="flex h-9 items-center gap-1.5 rounded-full bg-inverse px-3.5 text-[13px] font-semibold text-on-inverse">
          <Download size={14} /> Download backup
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} className="glass-strong flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium text-ink">
          <Upload size={14} /> Restore backup
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) restore(f);
            e.target.value = "";
          }}
        />
      </div>
      {status && <p className="text-xs">{status}</p>}
    </div>
  );
}
