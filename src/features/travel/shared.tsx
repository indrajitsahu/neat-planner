"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { ImagePlus, Loader2, MapPin, Search } from "lucide-react";
import { fmt } from "@/lib/date";
import type { ISODate, TripMember, TripPlan } from "@/lib/types";
import { cn } from "@/lib/utils";
import { sanitizeUrl } from "@/lib/security";
import { Field, Modal, PrimaryButton, inputCls } from "@/components/ui";
import { compressImage } from "@/features/notebook/NoteImages";
import { useTranslation } from "@/i18n";
import { COVERS, Cover } from "./Cover";
import { searchPlaces, type Place } from "./places";

export const TripMap = dynamic(() => import("./TripMap"), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-track" />,
});

export const rangeLabel = (a: ISODate, b: ISODate) =>
  a === b ? fmt(a, { day: "numeric", month: "short" }) : `${fmt(a, { day: "numeric", month: "short" })} - ${fmt(b, { day: "numeric", month: "short" })}`;

const initials = (name: string) =>
  name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

export function Avatar({ m, size = 28, ring = "var(--glass-strong)" }: { m: TripMember; size?: number; ring?: string }) {
  const src = sanitizeUrl(m.avatar);
  if (src)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" title={m.name} referrerPolicy="no-referrer" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size, boxShadow: `0 0 0 2px ${ring}` }} />
    );
  return (
    <span
      title={m.name}
      className="grid shrink-0 place-items-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, background: m.color, fontSize: size * 0.38, boxShadow: `0 0 0 2px ${ring}` }}
    >
      {initials(m.name)}
    </span>
  );
}

export function AvatarStack({ members, max = 3, size = 28, ring }: { members: TripMember[]; max?: number; size?: number; ring?: string }) {
  if (!members.length) return null;
  return (
    <span className="flex items-center">
      <span className="flex -space-x-2">
        {members.slice(0, max).map((m) => (
          <Avatar key={m.name + m.email} m={m} size={size} ring={ring} />
        ))}
      </span>
      {members.length > max && <span className="ml-1.5 text-xs font-semibold">+{members.length - max}</span>}
    </span>
  );
}

// Preset covers plus an uploaded photo
export function CoverPicker({ value, onChange }: { value?: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {Object.entries(COVERS).map(([key, s]) => (
        <button
          key={key}
          type="button"
          title={s.label}
          aria-label={`${s.label} cover`}
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={cn("h-11 w-14 overflow-hidden rounded-xl transition", value === key ? "ring-2 ring-accent ring-offset-2 ring-offset-[var(--bg)]" : "opacity-80 hover:opacity-100")}
        >
          <Cover value={key} />
        </button>
      ))}
      <label
        className={cn(
          "grid h-11 w-14 cursor-pointer place-items-center overflow-hidden rounded-xl border border-dashed border-line text-ink-soft hover:text-ink",
          value?.startsWith("data:") && "border-solid ring-2 ring-accent",
        )}
        title="Upload a photo"
      >
        {value?.startsWith("data:") ? <Cover value={value} /> : <ImagePlus size={16} />}
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            const img = f && (await compressImage(f).catch(() => null));
            if (img) onChange(img.src);
          }}
        />
      </label>
    </div>
  );
}

// Text field + OpenStreetMap lookup; picking a result fills the name and coordinates
export function PlaceField({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: { name: string; lat?: number; lng?: number }) => void;
  placeholder: string;
}) {
  const [results, setResults] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState(false);
  const find = async () => {
    if (!value.trim()) return;
    setBusy(true);
    setResults(await searchPlaces(value).catch(() => []));
    setBusy(false);
  };
  return (
    <div className="relative">
      <div className="flex gap-2">
        <input
          value={value}
          onChange={(e) => onChange({ name: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              find();
            }
          }}
          placeholder={placeholder}
          className={inputCls}
        />
        <button type="button" onClick={find} className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-track px-3 text-xs font-semibold hover:text-ink" title="Find on map">
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Find
        </button>
      </div>
      {results && (
        <ul className="glass-strong absolute inset-x-0 top-11 z-20 max-h-56 overflow-auto rounded-2xl p-1 shadow-xl">
          {results.length === 0 && <li className="px-3 py-2 text-xs text-ink-faint">No places found</li>}
          {results.map((r) => (
            <li key={r.name + r.lat}>
              <button
                type="button"
                onClick={() => {
                  onChange({ name: r.name.split(",").slice(0, 2).join(",").trim(), lat: r.lat, lng: r.lng });
                  setResults(null);
                }}
                className="flex w-full items-start gap-2 rounded-xl px-3 py-2 text-left text-xs hover:bg-track"
              >
                <MapPin size={13} className="mt-0.5 shrink-0 text-accent" />
                <span className="line-clamp-2">{r.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export type PlanDraft = Partial<TripPlan> & { date: ISODate };

export function PlanModal({
  draft,
  onClose,
  onSave,
}: {
  draft: PlanDraft | null;
  onClose: () => void;
  onSave: (p: Omit<TripPlan, "id" | "tripId"> & { id?: string }) => void;
}) {
  return (
    <Modal open={!!draft} onClose={onClose} title={draft?.id ? "Edit plan" : "Add plan"} width="max-w-lg">
      {draft && <PlanForm key={draft.id ?? "new"} draft={draft} onSave={onSave} />}
    </Modal>
  );
}

function PlanForm({ draft, onSave }: { draft: PlanDraft; onSave: (p: Omit<TripPlan, "id" | "tripId"> & { id?: string }) => void }) {
  const [p, setP] = useState<PlanDraft>({ cover: "alps", ...draft });
  const { t } = useTranslation();
  const set = (patch: Partial<TripPlan>) => setP((x) => ({ ...x, ...patch }));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!p.title?.trim()) return;
        onSave({ ...p, title: p.title.trim(), time: p.time || undefined, endTime: p.endTime || undefined });
      }}
    >
      <Field label="Title">
        <input autoFocus value={p.title ?? ""} onChange={(e) => set({ title: e.target.value })} placeholder={t("What are you doing?")} className={inputCls} />
      </Field>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Field label="Date">
          <input type="date" value={p.date} onChange={(e) => e.target.value && set({ date: e.target.value })} className={inputCls} />
        </Field>
        <Field label="Start">
          <input type="time" value={p.time ?? ""} onChange={(e) => set({ time: e.target.value })} className={inputCls} />
        </Field>
        <Field label="End">
          <input type="time" value={p.endTime ?? ""} onChange={(e) => set({ endTime: e.target.value })} className={inputCls} />
        </Field>
      </div>
      <Field label="Location">
        <PlaceField value={p.location ?? ""} placeholder="Search a place" onChange={(v) => set({ location: v.name, lat: v.lat ?? p.lat, lng: v.lng ?? p.lng })} />
      </Field>
      {p.lat !== undefined && (
        <p className="-mt-1 flex items-center gap-1 text-[11px] text-ink-faint">
          <MapPin size={11} /> Pinned at {p.lat.toFixed(3)}, {p.lng?.toFixed(3)}
        </p>
      )}
      <Field label="Cover">
        <CoverPicker value={p.cover} onChange={(cover) => set({ cover })} />
      </Field>
      <Field label="Notes">
        <textarea value={p.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} rows={2} className={cn(inputCls, "h-auto py-2")} />
      </Field>
      <PrimaryButton type="submit" disabled={!p.title?.trim()}>
        {draft.id ? "Save plan" : "Add plan"}
      </PrimaryButton>
    </form>
  );
}
